use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    response::{IntoResponse, Response},
    routing::get,
};
use serde_json::{Value, json};
use tracing::error;

use crate::{
    AppState,
    auth::ViewerClaims,
    config::env_config,
    models::service::{Service, Stats},
};

mod auth;
mod channels;
mod logs;
mod maintenance;
mod push;
mod service;
mod settings;
mod status_pages;

pub use status_pages::{page_shell, status_domain};
mod users;

/// The response for actions turned off in the public demo, when it is one.
pub(crate) fn demo_forbidden() -> Option<Response> {
    env_config().demo.then(|| {
        (
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "Disabled in the demo", "message": "Disabled in the demo" })),
        )
            .into_response()
    })
}

async fn stats(_: ViewerClaims, State(state): State<AppState>) -> (StatusCode, Json<Value>) {
    match Service::get_stats(&state.pool).await {
        Ok(stats) => (StatusCode::OK, Json(json!({"stats": stats}))),
        Err(e) => {
            error!("{e}");
            (StatusCode::OK, Json(json!({"stats": Stats::default()})))
        }
    }
}

pub fn routes() -> Router<AppState> {
    let stats_route = Router::new().route("/stats", get(stats));

    Router::new()
        .merge(auth::routes())
        .merge(channels::routes())
        .merge(service::routes())
        .merge(status_pages::routes())
        .merge(logs::routes())
        .merge(maintenance::routes())
        .merge(push::routes())
        .merge(settings::routes())
        .merge(users::routes())
        .merge(stats_route)
        .fallback(root)
}

// fallback handler that responds with a 404
async fn root() -> (StatusCode, Json<Value>) {
    (
        StatusCode::NOT_FOUND,
        Json(json!({ "message": "Not Found" })),
    )
}
