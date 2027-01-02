use std::{
    ops::Deref,
    sync::{
        Arc,
        atomic::{AtomicI64, Ordering},
    },
};

use apalis::prelude::*;
use apalis_sql::sqlite::SqliteStorage;
use chrono::{DateTime, TimeDelta, Utc};
use sqlx::sqlite::SqlitePool;
use tracing::{debug, error, info};

use crate::{
    job::CheckJob,
    models::{log::Log, notification::Notification, service::Service, settings::Settings},
};

/// How often finished jobs are removed, in seconds.
const VACUUM_EVERY: i64 = 60;
/// How often old logs and alert history are pruned, in seconds.
const PRUNE_EVERY: i64 = 60 * 60;

#[derive(Clone)]
pub struct TimerService {
    pub pool: SqlitePool,
    /// Days of logs and alert history to keep when Settings has none saved.
    pub default_retention_days: u32,
    last_vacuum: Arc<AtomicI64>,
    last_prune: Arc<AtomicI64>,
}

/// Claim a periodic task if `every` seconds have passed since it last ran.
/// Only one caller wins, so overlapping ticks can't run it twice.
fn claim(last: &AtomicI64, now: i64, every: i64) -> bool {
    let prev = last.load(Ordering::Relaxed);
    now - prev >= every
        && last
            .compare_exchange(prev, now, Ordering::Relaxed, Ordering::Relaxed)
            .is_ok()
}

impl TimerService {
    pub fn new(pool: SqlitePool, default_retention_days: u32) -> Self {
        let now = Utc::now().timestamp();
        Self {
            pool,
            default_retention_days,
            last_vacuum: Arc::new(AtomicI64::new(now)),
            // Prune soon after start rather than an hour in.
            last_prune: Arc::new(AtomicI64::new(now - PRUNE_EVERY + VACUUM_EVERY)),
        }
    }

    /// Delete logs and alert history past the retention period. It is read on
    /// every run so a change in Settings applies without a restart.
    async fn prune(&self) -> sqlx::Result<()> {
        let retention_days = Settings::load(&self.pool, self.default_retention_days)
            .await?
            .log_retention_days;
        if retention_days == 0 {
            return Ok(());
        }
        let before = Utc::now() - TimeDelta::days(retention_days.into());
        let logs = Log::prune(&self.pool, before).await?;
        let notifications = Notification::prune(&self.pool, before).await?;
        if logs + notifications > 0 {
            info!("Removed {logs} logs and {notifications} alerts older than {before}");
        }
        Ok(())
    }

    // apalis-cron hands every tick a `Default` job, so the Timer is always the
    // epoch and can't be used to tell the time.
    pub async fn execute(&self, _job: Timer) -> Result<(), Box<dyn std::error::Error>> {
        let mut storage: SqliteStorage<CheckJob> = SqliteStorage::new(self.pool.clone());
        let now = Utc::now().timestamp();

        for service in Service::due(&self.pool, now).await? {
            // Reschedule before queueing so a failed push skips one run instead of
            // queueing the service again on every tick.
            let next_run_at = now + i64::from(service.interval.max(1));
            Service::set_next_run(&self.pool, service.id, next_run_at).await?;
            storage
                .push(CheckJob {
                    service_id: service.id,
                })
                .await?;
        }

        if claim(&self.last_vacuum, now, VACUUM_EVERY) {
            let removed = storage.vacuum().await?;
            if removed > 0 {
                debug!("Removed {removed} finished jobs");
            }
        }
        if claim(&self.last_prune, now, PRUNE_EVERY) {
            self.prune().await?;
        }
        Ok(())
    }
}

#[derive(Default, Debug, Clone)]
pub struct Timer(DateTime<Utc>);

impl From<DateTime<Utc>> for Timer {
    fn from(t: DateTime<Utc>) -> Self {
        Timer(t)
    }
}

impl Deref for Timer {
    type Target = DateTime<Utc>;

    fn deref(&self) -> &Self::Target {
        &self.0
    }
}

pub async fn run_timer_cron_service(
    job: Timer,
    svc: Data<TimerService>,
    worker: Worker<Context>,
    id: TaskId,
) -> bool {
    let timer = Utc::now().to_rfc3339();
    let wid = worker.id();
    match svc.execute(job).await {
        Ok(_) => true,
        Err(e) => {
            error!(
                worker = wid.to_string(),
                id = id.to_string(),
                timer = timer,
                "{e}"
            );
            false
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn claim_runs_once_per_period() {
        let last = AtomicI64::new(1_000);
        assert!(!claim(&last, 1_059, 60), "too soon");
        assert!(claim(&last, 1_060, 60));
        assert!(!claim(&last, 1_060, 60), "a second tick in the same second");
        assert!(!claim(&last, 1_119, 60));
        assert!(claim(&last, 1_200, 60), "late ticks still run it");
        assert_eq!(last.load(Ordering::Relaxed), 1_200);
    }
}
