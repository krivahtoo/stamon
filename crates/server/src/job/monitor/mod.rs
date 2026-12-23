use std::{
    collections::HashMap,
    sync::{Arc, LazyLock, Mutex},
    time::Duration,
};

use alerts::{Alert, AlertStatus};
use apalis::prelude::{Context, Data, Storage, Worker};
use apalis_sql::sqlite::SqliteStorage;
use checks::{CheckConfig, CheckOutcome, CheckStatus, Targets};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::{Mutex as AsyncMutex, OwnedMutexGuard};
use tracing::{debug, error};

use crate::{
    AppState,
    config::env_config,
    job::AlertJob,
    models::{
        channel::Channel,
        log::{Log, LogForCreate, Status},
        maintenance::Maintenance,
        service::{NoPushSince, Service},
    },
    ws::{Event, Level, Notification},
};

/// A queued check. The service is loaded when the job runs, so it always uses
/// the latest settings and retry state.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckJob {
    pub service_id: u32,
}

fn to_log(service_id: u32, time: DateTime<Utc>, outcome: CheckOutcome) -> LogForCreate {
    LogForCreate {
        service_id,
        status: match outcome.status {
            CheckStatus::Up => Status::Up,
            CheckStatus::Down => Status::Down,
            CheckStatus::Error => Status::Failed,
        },
        message: outcome.message,
        time: Some(time),
        duration: outcome.latency.as_millis().try_into().unwrap_or(u32::MAX),
    }
}

/// Result of applying a service's invert and retry settings to a raw check.
#[derive(Debug)]
struct Evaluation {
    log: LogForCreate,
    consecutive_failures: u32,
    /// The failure isn't confirmed yet; check again after `retry_interval`.
    retrying: bool,
}

fn evaluate(svc: &Service, mut log: LogForCreate) -> Evaluation {
    if svc.invert {
        match log.status {
            Status::Up => {
                log.status = Status::Down;
                log.message = Some("Service responded but the check is inverted".into());
            }
            Status::Down => {
                log.status = Status::Up;
                log.message = None;
            }
            _ => (),
        }
    }

    let mut retrying = false;
    let consecutive_failures = match log.status {
        Status::Up => 0,
        Status::Down => {
            let failures = svc.consecutive_failures.saturating_add(1);
            // A service that is already down doesn't need confirming again.
            if !matches!(svc.last_status, Status::Down) && failures <= svc.retry {
                retrying = true;
                log.status = Status::Pending;
                log.message = Some(format!(
                    "Retry {failures}/{}: {}",
                    svc.retry,
                    log.message.as_deref().unwrap_or("check failed")
                ));
            }
            failures
        }
        // Monitor errors and maintenance say nothing about the service itself.
        Status::Pending | Status::Failed | Status::Maintenance => svc.consecutive_failures,
    };

    Evaluation {
        log,
        consecutive_failures,
        retrying,
    }
}

fn transition_notification(name: &str, from: Status, to: Status) -> Option<Notification> {
    match (from, to) {
        (Status::Down, Status::Up) => Some(Notification {
            message: format!("Service {name} back Up"),
            title: "Back Up".to_string(),
            level: Level::Success,
        }),
        (Status::Failed, Status::Up | Status::Down) => Some(Notification {
            message: format!("Service {name} check success"),
            title: "Monitor Success".to_string(),
            level: Level::Info,
        }),
        (Status::Up | Status::Pending | Status::Maintenance, Status::Down) => Some(Notification {
            message: format!("Service {name} is Down"),
            title: "Service Down".to_string(),
            level: Level::Warning,
        }),
        _ => None,
    }
}

/// When a push monitor's next heartbeat is due (unix seconds), or `None`
/// for monitors that are actively checked.
pub fn push_deadline(svc: &Service) -> Option<i64> {
    let CheckConfig::Push(push) = &svc.config else {
        return None;
    };
    let last_push_at = svc.last_push_at.unwrap_or(0);
    Some(last_push_at + i64::from(svc.interval) + i64::from(push.grace_secs))
}

pub async fn job_monitor(job: CheckJob, worker: Worker<Context>, state: Data<AppState>) {
    let svc = match Service::get(&state.pool, job.service_id).await {
        Ok(Some(svc)) if svc.active => svc,
        Ok(_) => {
            debug!(
                worker = worker.id().to_string(),
                "Service {} removed or paused", job.service_id
            );
            return;
        }
        Err(e) => {
            error!("Failed to load service {}: {e}", job.service_id);
            return;
        }
    };

    let time = Utc::now();
    match Maintenance::active_for_service(&state.pool, svc.id, time).await {
        Ok(Some(window)) => {
            let log = LogForCreate {
                service_id: svc.id,
                status: Status::Maintenance,
                message: Some(format!("Maintenance: {}", window.title)),
                time: Some(time),
                duration: 0,
            };
            record_log(&state, &svc, log, None).await;
            return;
        }
        Ok(None) => (),
        // Better to check and maybe alert than to skip checks.
        Err(e) => error!("Failed to look up maintenance for service {}: {e}", svc.id),
    }

    let outcome = match push_deadline(&svc) {
        // Not late yet; look again when the heartbeat is due.
        Some(deadline) if time.timestamp() < deadline => {
            if let Err(e) = Service::set_next_run(&state.pool, svc.id, deadline).await {
                error!("Failed to schedule service {}: {e}", svc.id);
            }
            return;
        }
        // Late. A heartbeat may still arrive before this is stored, so it's
        // only stored if none has.
        Some(_) => {
            let outcome = CheckOutcome {
                status: CheckStatus::Down,
                latency: Duration::ZERO,
                message: Some(format!(
                    "No heartbeat received for {}s",
                    time.timestamp() - svc.last_push_at.unwrap_or(0)
                )),
            };
            let guard = NoPushSince(svc.last_push_at);
            record_log(&state, &svc, to_log(svc.id, time, outcome), Some(guard)).await;
            return;
        }
        None => {
            // The demo is open to anyone, so it mustn't reach its own network.
            let targets = if env_config().demo {
                Targets::Public
            } else {
                Targets::Any
            };
            svc.config
                .check_targets(Duration::from_secs(svc.timeout.max(1).into()), targets)
                .await
        }
    };
    debug!(
        worker = worker.id().to_string(),
        "Service {} checked: {:?}", svc.id, outcome.status
    );
    record(&state, &svc, time, outcome).await;
}

/// Apply invert and retries to a check result, then store and announce it.
/// The alert a status change warrants: only confirmed changes, so retries
/// and monitor errors stay quiet.
fn alert_status(from: Status, to: Status) -> Option<AlertStatus> {
    match (from, to) {
        (Status::Up | Status::Pending | Status::Maintenance, Status::Down) => {
            Some(AlertStatus::Down)
        }
        (Status::Down, Status::Up) => Some(AlertStatus::Up),
        _ => None,
    }
}

/// Queue the alert for every channel the service sends to.
async fn queue_alerts(state: &AppState, svc: &Service, log: &LogForCreate) {
    let Some(status) = alert_status(svc.last_status, log.status) else {
        return;
    };
    let channels = match Channel::for_service(&state.pool, svc.id).await {
        Ok(channels) => channels,
        Err(e) => {
            error!("Failed to load channels for service {}: {e}", svc.id);
            return;
        }
    };
    let alert = Alert {
        service_id: svc.id,
        service_name: svc.name.clone(),
        target: svc.target.clone(),
        status,
        message: log.message.clone(),
        time: log.time.unwrap_or_else(Utc::now),
    };
    let mut storage: SqliteStorage<AlertJob> = SqliteStorage::new(state.pool.clone());
    for channel in channels {
        let job = AlertJob {
            channel_id: channel.id,
            alert: alert.clone(),
        };
        if let Err(e) = storage.push(job).await {
            error!("Failed to queue alert for channel {}: {e}", channel.id);
        }
    }
}

pub async fn record(state: &AppState, svc: &Service, time: DateTime<Utc>, outcome: CheckOutcome) {
    if outcome.status == CheckStatus::Error
        && let Err(e) = state.tx.send(Event::Notification(Notification {
            message: format!(
                "Could not check {}: {}",
                svc.name,
                outcome.message.as_deref().unwrap_or("unknown error")
            ),
            title: "Monitor Error".to_string(),
            level: Level::Error,
        }))
    {
        error!("Failed to send notification: {:?}", e);
    }
    record_log(state, svc, to_log(svc.id, time, outcome), None).await;
}

/// Hold while storing, announcing and queueing a service's result, so one
/// transition's alerts are queued before the next transition is stored. A
/// missed-heartbeat Down can't then be queued after the recovery that
/// replaced it.
async fn lock_service(id: u32) -> OwnedMutexGuard<()> {
    static LOCKS: LazyLock<Mutex<HashMap<u32, Arc<AsyncMutex<()>>>>> =
        LazyLock::new(Default::default);
    let lock = LOCKS
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .entry(id)
        .or_default()
        .clone();
    lock.lock_owned().await
}

/// Store a result, then announce it and queue its alerts. With a `guard`,
/// nothing happens if a heartbeat has arrived since the result was decided.
async fn record_log(
    state: &AppState,
    svc: &Service,
    log: LogForCreate,
    guard: Option<NoPushSince>,
) {
    let Evaluation {
        log: status_log,
        consecutive_failures,
        retrying,
    } = evaluate(svc, log);

    let _lock = lock_service(svc.id).await;
    let stored = match guard {
        Some(guard) => Log::insert_unless_pushed(&state.pool, status_log.clone(), guard).await,
        None => Log::insert(&state.pool, status_log.clone())
            .await
            .map(|_| true),
    };
    match stored {
        Ok(true) => (),
        Ok(false) => {
            debug!(
                "Heartbeat for service {} arrived during its deadline check; not marking it down",
                svc.id
            );
            return;
        }
        // A heartbeat may have arrived, so a guarded Down that wasn't stored
        // can't be trusted; the next deadline check tries again.
        Err(e) if guard.is_some() => {
            error!("Failed to store log for service {}: {e}", svc.id);
            return;
        }
        // Otherwise still announce it: better a result that wasn't saved
        // than silence.
        Err(e) => error!("Failed to store log for service {}: {e}", svc.id),
    }

    if let Err(e) = state.tx.send(Event::Log(status_log.clone())) {
        error!("Failed to send notification: {:?}", e);
    }

    if let Some(notification) =
        transition_notification(&svc.name, svc.last_status, status_log.status)
        && let Err(e) = state.tx.send(Event::Notification(notification))
    {
        error!("Failed to send notification: {:?}", e);
    }
    queue_alerts(state, svc, &status_log).await;

    let failures = match guard {
        Some(guard) => {
            Service::set_consecutive_failures_unless_pushed(
                &state.pool,
                svc.id,
                consecutive_failures,
                guard,
            )
            .await
        }
        None => Service::set_consecutive_failures(&state.pool, svc.id, consecutive_failures).await,
    };
    if let Err(e) = failures {
        error!("Failed to update failure count for service {}: {e}", svc.id);
    }
    if retrying {
        let delay = if svc.retry_interval > 0 {
            svc.retry_interval
        } else {
            svc.interval
        };
        let next_run_at = Utc::now().timestamp() + i64::from(delay.max(1));
        if let Err(e) = Service::set_next_run(&state.pool, svc.id, next_run_at).await {
            error!("Failed to schedule retry for service {}: {e}", svc.id);
        }
    }
}

#[cfg(test)]
mod tests {
    use checks::{PingConfig, PushConfig};

    use super::*;

    fn service(url: &str) -> Service {
        Service {
            id: 1,
            user_id: 1,
            active: true,
            name: "test".into(),
            interval: 60,
            timeout: 5,
            last_status: Status::Up,
            retry: 0,
            retry_interval: 0,
            invert: false,
            consecutive_failures: 0,
            next_run_at: 0,
            last_push_at: None,
            config: CheckConfig::Ping(PingConfig { host: url.into() }),
            tags: vec![],
            service_type: "ping".into(),
            target: Some(url.into()),
        }
    }

    /// A push monitor that last heard from its job at 1000 and is up.
    async fn push_service(pool: &sqlx::SqlitePool) -> sqlx::Result<(AppState, Service)> {
        sqlx::query("INSERT INTO Users (username, password) VALUES ('admin', 'x')")
            .execute(pool)
            .await?;
        sqlx::query(
            r#"INSERT INTO Services (
                   user_id, active, name, interval, timeout, retry, retry_interval, invert,
                   last_status, last_push_at, config, tags
               )
               VALUES (1, 1, 'cron', 60, 10, 0, 0, 0, 1, 1000,
                       '{"type":"push","token":"cron-token-123456","grace_secs":10}', '[]')"#,
        )
        .execute(pool)
        .await?;
        let svc = Service::get(pool, 1).await?.unwrap();
        let (tx, _) = tokio::sync::broadcast::channel(16);
        let state = std::sync::Arc::new(crate::AppStateInner {
            pool: pool.clone(),
            tx,
        });
        Ok((state, svc))
    }

    fn missed_heartbeat() -> LogForCreate {
        LogForCreate {
            service_id: 1,
            status: Status::Down,
            message: Some("No heartbeat received for 75s".into()),
            time: Some(Utc::now()),
            duration: 0,
        }
    }

    async fn log_count(pool: &sqlx::SqlitePool) -> sqlx::Result<i64> {
        sqlx::query_scalar("SELECT COUNT(*) FROM Logs WHERE service_id = 1")
            .fetch_one(pool)
            .await
    }

    #[sqlx::test]
    async fn heartbeat_during_deadline_check_prevents_down(
        pool: sqlx::SqlitePool,
    ) -> sqlx::Result<()> {
        let (state, stale) = push_service(&pool).await?;
        let mut events = state.tx.subscribe();

        // The job has loaded the service and found it late; the heartbeat
        // lands before the job stores its result.
        Service::record_push(&pool, stale.id, 2_000, 2_070).await?;
        let guard = NoPushSince(stale.last_push_at);
        record_log(&state, &stale, missed_heartbeat(), Some(guard)).await;

        assert_eq!(log_count(&pool).await?, 0, "no Down log");
        let svc = Service::get(&pool, 1).await?.unwrap();
        assert!(matches!(svc.last_status, Status::Up));
        assert_eq!(svc.consecutive_failures, 0);
        assert!(events.try_recv().is_err(), "nothing announced");
        Ok(())
    }

    #[sqlx::test]
    async fn missed_heartbeat_marks_down(pool: sqlx::SqlitePool) -> sqlx::Result<()> {
        let (state, svc) = push_service(&pool).await?;
        let mut events = state.tx.subscribe();

        let guard = NoPushSince(svc.last_push_at);
        record_log(&state, &svc, missed_heartbeat(), Some(guard)).await;

        assert_eq!(log_count(&pool).await?, 1);
        let svc = Service::get(&pool, 1).await?.unwrap();
        assert!(matches!(svc.last_status, Status::Down));
        assert_eq!(svc.consecutive_failures, 1);
        assert!(matches!(events.try_recv(), Ok(Event::Log(_))));
        Ok(())
    }

    #[sqlx::test]
    async fn heartbeat_after_stored_down_counts_failures_from_zero(
        pool: sqlx::SqlitePool,
    ) -> sqlx::Result<()> {
        let (_state, svc) = push_service(&pool).await?;
        let guard = NoPushSince(svc.last_push_at);
        assert!(Log::insert_unless_pushed(&pool, missed_heartbeat(), guard).await?);

        // The heartbeat lands before the job updates the failure count.
        Service::record_push(&pool, svc.id, 2_000, 2_070).await?;
        Service::set_consecutive_failures(&pool, svc.id, 0).await?;
        Service::set_consecutive_failures_unless_pushed(&pool, svc.id, 1, guard).await?;

        assert_eq!(
            Service::get(&pool, 1).await?.unwrap().consecutive_failures,
            0
        );
        Ok(())
    }

    #[test]
    fn maintenance_keeps_failure_count_and_alerts_if_down_after() {
        let mut svc = service("x");
        svc.consecutive_failures = 2;
        let during = evaluate(&svc, log(Status::Maintenance));
        assert!(matches!(during.log.status, Status::Maintenance));
        assert_eq!(during.consecutive_failures, 2);
        assert!(!during.retrying);

        assert_eq!(
            alert_status(Status::Up, Status::Maintenance),
            None,
            "entering maintenance is planned"
        );
        assert_eq!(alert_status(Status::Maintenance, Status::Up), None);
        assert_eq!(
            alert_status(Status::Maintenance, Status::Down),
            Some(AlertStatus::Down)
        );
    }

    #[test]
    fn alerts_only_on_confirmed_changes() {
        assert_eq!(
            alert_status(Status::Up, Status::Down),
            Some(AlertStatus::Down)
        );
        assert_eq!(
            alert_status(Status::Pending, Status::Down),
            Some(AlertStatus::Down),
            "after retries, or a new service's first check"
        );
        assert_eq!(
            alert_status(Status::Down, Status::Up),
            Some(AlertStatus::Up)
        );
        assert_eq!(
            alert_status(Status::Up, Status::Pending),
            None,
            "still retrying"
        );
        assert_eq!(alert_status(Status::Pending, Status::Up), None);
        assert_eq!(alert_status(Status::Down, Status::Down), None);
        assert_eq!(alert_status(Status::Up, Status::Failed), None);
    }

    #[test]
    fn push_deadline_counts_from_last_heartbeat() {
        let mut svc = service("x");
        assert_eq!(push_deadline(&svc), None, "active checks have no deadline");

        svc.config = CheckConfig::Push(PushConfig {
            token: "t".repeat(16),
            grace_secs: 15,
        });
        svc.interval = 60;
        svc.last_push_at = Some(1_000);
        assert_eq!(push_deadline(&svc), Some(1_075));
    }

    #[test]
    fn outcome_maps_to_log() {
        let time = Utc::now();
        let log = to_log(
            7,
            time,
            CheckOutcome {
                status: CheckStatus::Error,
                latency: Duration::from_millis(1500),
                message: Some("no permission".into()),
            },
        );
        assert!(matches!(log.status, Status::Failed));
        assert_eq!(log.service_id, 7);
        assert_eq!(log.duration, 1500);
        assert_eq!(log.time, Some(time));
        assert_eq!(log.message.as_deref(), Some("no permission"));
    }

    fn log(status: Status) -> LogForCreate {
        LogForCreate {
            status,
            message: Some("boom".into()),
            ..Default::default()
        }
    }

    #[test]
    fn invert_flips_up_and_down() {
        let mut svc = service("x");
        svc.invert = true;

        let up = evaluate(&svc, log(Status::Down));
        assert!(matches!(up.log.status, Status::Up));
        assert_eq!(up.consecutive_failures, 0);

        let down = evaluate(&svc, log(Status::Up));
        assert!(matches!(down.log.status, Status::Down));

        let failed = evaluate(&svc, log(Status::Failed));
        assert!(matches!(failed.log.status, Status::Failed));
    }

    #[test]
    fn retries_before_marking_down() {
        let mut svc = service("x");
        svc.retry = 2;

        let first = evaluate(&svc, log(Status::Down));
        assert!(matches!(first.log.status, Status::Pending));
        assert!(first.retrying);
        assert_eq!(first.consecutive_failures, 1);
        assert_eq!(first.log.message.as_deref(), Some("Retry 1/2: boom"));

        svc.last_status = Status::Pending;
        svc.consecutive_failures = 2;
        let confirmed = evaluate(&svc, log(Status::Down));
        assert!(matches!(confirmed.log.status, Status::Down));
        assert!(!confirmed.retrying);
        assert_eq!(confirmed.consecutive_failures, 3);
    }

    #[test]
    fn no_retry_when_already_down_or_disabled() {
        let mut svc = service("x");
        assert!(matches!(
            evaluate(&svc, log(Status::Down)).log.status,
            Status::Down
        ));

        svc.retry = 3;
        svc.last_status = Status::Down;
        assert!(matches!(
            evaluate(&svc, log(Status::Down)).log.status,
            Status::Down
        ));
    }

    #[test]
    fn up_resets_failures() {
        let mut svc = service("x");
        svc.consecutive_failures = 4;
        assert_eq!(evaluate(&svc, log(Status::Up)).consecutive_failures, 0);
    }

    #[test]
    fn notifies_on_transitions() {
        let n = |from, to| transition_notification("svc", from, to).map(|n| n.title);
        assert_eq!(n(Status::Up, Status::Down).as_deref(), Some("Service Down"));
        assert_eq!(
            n(Status::Pending, Status::Down).as_deref(),
            Some("Service Down")
        );
        assert_eq!(n(Status::Down, Status::Up).as_deref(), Some("Back Up"));
        assert!(n(Status::Up, Status::Pending).is_none());
        assert!(n(Status::Pending, Status::Up).is_none());
        assert!(n(Status::Down, Status::Down).is_none());
    }
}
