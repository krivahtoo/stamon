use std::path::Path as FilePath;

use axum::{
    Json, Router,
    body::Body,
    extract::{Path, Request, State},
    http::{
        HeaderMap, Method, StatusCode,
        header::{CONTENT_TYPE, HOST},
    },
    middleware::Next,
    response::{IntoResponse, Response},
    routing::{get, put},
};
use axum_macros::debug_handler;
use chrono::Utc;
use serde_json::json;
use tower::ServiceExt;
use tower_http::services::ServeDir;
use tracing::error;

use crate::{
    AppState,
    auth::{EditorClaims, ViewerClaims},
    config::env_config,
    models::{
        missing_ids,
        status_page::{StatusPage, StatusPageForSave, normalize_domain},
    },
};

/// The meta tag naming the page a status page domain serves, which the
/// frontend reads to render that page at `/`.
const SLUG_META: &str = "stamon-status-page";

fn message(status: StatusCode, message: &str) -> Response {
    (status, Json(json!({ "message": message }))).into_response()
}

fn internal_error(e: sqlx::Error) -> Response {
    error!("{e}");
    message(StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
}

/// The host names a request was sent to: `Host`, and `X-Forwarded-Host` for
/// proxies that rewrite `Host`, normalized and without a port.
fn request_hosts(headers: &HeaderMap) -> Vec<String> {
    let mut hosts: Vec<String> = [HOST.as_str(), "x-forwarded-host"]
        .into_iter()
        .filter_map(|name| headers.get(name)?.to_str().ok())
        // Proxies may list several hosts; the first is the client's.
        .filter_map(|value| value.split(',').next())
        .map(|host| match host.trim().rsplit_once(':') {
            Some((name, port)) if port.chars().all(|c| c.is_ascii_digit()) => name,
            _ => host,
        })
        .filter_map(normalize_domain)
        .collect();
    hosts.dedup();
    hosts
}

/// The response rejecting an invalid page, if it is one. `headers` are the
/// saving request's, to keep a page from taking over Stamon's own domain.
async fn rejection(
    state: &AppState,
    headers: &HeaderMap,
    page: &StatusPageForSave,
    page_id: Option<u32>,
) -> Option<Response> {
    if let Err(e) = page.validate() {
        return Some(message(StatusCode::BAD_REQUEST, &e));
    }
    match StatusPage::get_by_slug(&state.pool, &page.slug).await {
        Ok(Some(other)) if Some(other.id) != page_id => {
            return Some(message(StatusCode::CONFLICT, "Slug is already in use"));
        }
        Ok(_) => (),
        Err(e) => return Some(internal_error(e)),
    }
    if let Some(domain) = &page.domain {
        if request_hosts(headers).contains(domain) {
            return Some(message(
                StatusCode::BAD_REQUEST,
                "The domain is the one Stamon is opened on; use a separate domain for the page",
            ));
        }
        match StatusPage::get_by_domain(&state.pool, domain).await {
            Ok(Some(other)) if Some(other.id) != page_id => {
                return Some(message(StatusCode::CONFLICT, "Domain is already in use"));
            }
            Ok(_) => (),
            Err(e) => return Some(internal_error(e)),
        }
    }
    match missing_ids(&state.pool, "Services", &page.service_ids).await {
        Ok(missing) if missing.is_empty() => None,
        Ok(missing) => Some(message(
            StatusCode::BAD_REQUEST,
            &format!("Unknown service ids: {missing:?}"),
        )),
        Err(e) => Some(internal_error(e)),
    }
}

#[debug_handler]
async fn list_pages(_: ViewerClaims, State(state): State<AppState>) -> Response {
    match StatusPage::list(&state.pool).await {
        Ok(pages) => Json(json!({ "status_pages": pages })).into_response(),
        Err(e) => internal_error(e),
    }
}

#[debug_handler(state = AppState)]
async fn add_page(
    EditorClaims(claims): EditorClaims,
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(mut page): Json<StatusPageForSave>,
) -> Response {
    page.normalize();
    if let Some(response) = rejection(&state, &headers, &page, None).await {
        return response;
    }
    page.user_id = Some(claims.user_id);
    match StatusPage::insert(&state.pool, page).await {
        Ok(id) => (
            StatusCode::CREATED,
            Json(json!({ "message": "Status page created", "id": id })),
        )
            .into_response(),
        Err(e) => internal_error(e),
    }
}

#[debug_handler(state = AppState)]
async fn replace_page(
    _: EditorClaims,
    State(state): State<AppState>,
    Path(page_id): Path<u32>,
    headers: HeaderMap,
    Json(mut page): Json<StatusPageForSave>,
) -> Response {
    page.normalize();
    if let Some(response) = rejection(&state, &headers, &page, Some(page_id)).await {
        return response;
    }
    match StatusPage::replace(&state.pool, page_id, page).await {
        Ok(true) => message(StatusCode::OK, "Status page updated"),
        Ok(false) => message(StatusCode::NOT_FOUND, "Status page not found"),
        Err(e) => internal_error(e),
    }
}

#[debug_handler(state = AppState)]
async fn delete_page(
    _: EditorClaims,
    State(state): State<AppState>,
    Path(page_id): Path<u32>,
) -> Response {
    match StatusPage::delete(&state.pool, page_id).await {
        Ok(0) => message(StatusCode::NOT_FOUND, "Status page not found"),
        Ok(_) => message(StatusCode::OK, "Status page deleted"),
        Err(e) => internal_error(e),
    }
}

/// A page's public data, if it is published.
async fn public_response(state: &AppState, page: &StatusPage) -> Response {
    if !page.published {
        return message(StatusCode::NOT_FOUND, "Status page not found");
    }
    match page.public_view(&state.pool, Utc::now()).await {
        Ok(view) => Json(view).into_response(),
        Err(e) => internal_error(e),
    }
}

/// A published status page. Public: no login needed.
#[debug_handler]
async fn public_page(State(state): State<AppState>, Path(slug): Path<String>) -> Response {
    match StatusPage::get_by_slug(&state.pool, &slug).await {
        Ok(Some(page)) => public_response(&state, &page).await,
        Ok(None) => message(StatusCode::NOT_FOUND, "Status page not found"),
        Err(e) => internal_error(e),
    }
}

/// The shell with a tag naming the page to render at `/`. Slugs are only
/// lowercase letters, digits and dashes, so they need no escaping.
fn with_slug_meta(html: Vec<u8>, slug: &str) -> Vec<u8> {
    String::from_utf8_lossy(&html)
        .replacen(
            "<head>",
            &format!(r#"<head><meta name="{SLUG_META}" content="{slug}">"#),
            1,
        )
        .into_bytes()
}

/// The frontend's app shell, which renders any route in the browser. With a
/// slug, it renders that status page at `/`.
async fn shell_response(shell: &FilePath, status: StatusCode, slug: Option<&str>) -> Response {
    match tokio::fs::read(shell).await {
        Ok(html) => {
            let html = match slug {
                Some(slug) => with_slug_meta(html, slug),
                None => html,
            };
            (status, [(CONTENT_TYPE, "text/html; charset=utf-8")], html).into_response()
        }
        Err(e) => {
            error!("Failed to read {}: {e}", shell.display());
            (StatusCode::NOT_FOUND, "Not Found").into_response()
        }
    }
}

/// Serve `/status/{slug}` with a status saying whether the page exists, for
/// link previews, search engines and uptime checkers. Other app routes fall
/// back to the shell with a 404.
pub async fn page_shell(State(state): State<AppState>, Path(slug): Path<String>) -> Response {
    let status = match StatusPage::get_by_slug(&state.pool, &slug).await {
        Ok(Some(page)) if page.published => StatusCode::OK,
        Ok(_) => StatusCode::NOT_FOUND,
        Err(e) => {
            error!("Failed to look up status page {slug}: {e}");
            StatusCode::INTERNAL_SERVER_ERROR
        }
    };
    shell_response(&env_config().assets_path.join("404.html"), status, None).await
}

/// Whether a path names a static file, such as a script or an image, rather
/// than an HTML page of the app.
fn is_asset(path: &str) -> bool {
    path.rsplit('/')
        .next()
        .and_then(|name| name.rsplit_once('.'))
        .is_some_and(|(_, ext)| !ext.is_empty() && !ext.eq_ignore_ascii_case("html"))
}

/// What a status page domain serves: the page at `/`, its public data, and
/// the static files it needs. The dashboard, the rest of the API and `/ws`
/// stay on Stamon's own domain.
async fn serve_on_domain(state: &AppState, page: &StatusPage, req: Request) -> Response {
    if !matches!(*req.method(), Method::GET | Method::HEAD) {
        return message(StatusCode::METHOD_NOT_ALLOWED, "Method not allowed");
    }
    let path = req.uri().path();
    if path == "/" {
        let status = if page.published {
            StatusCode::OK
        } else {
            StatusCode::NOT_FOUND
        };
        let shell = env_config().assets_path.join("404.html");
        return shell_response(&shell, status, Some(&page.slug)).await;
    }
    if path == format!("/api/status/{}", page.slug) {
        return public_response(state, page).await;
    }
    if is_asset(path) {
        let Ok(res) = ServeDir::new(&env_config().assets_path).oneshot(req).await;
        return res.map(Body::new);
    }
    (StatusCode::NOT_FOUND, "Not Found").into_response()
}

/// Serve requests for a status page's own domain from that page, and pass
/// every other request on to the app.
pub async fn status_domain(State(state): State<AppState>, req: Request, next: Next) -> Response {
    for host in request_hosts(req.headers()) {
        match StatusPage::get_by_domain(&state.pool, &host).await {
            Ok(Some(page)) => return serve_on_domain(&state, &page, req).await,
            Ok(None) => (),
            // Falling back to the app would show the dashboard on the page's domain.
            Err(e) => return internal_error(e),
        }
    }
    next.run(req).await
}

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/status-pages", get(list_pages).post(add_page))
        .route("/status-pages/{id}", put(replace_page).delete(delete_page))
        .route("/status/{slug}", get(public_page))
}

#[cfg(test)]
mod tests {
    use axum::body::to_bytes;

    use super::*;

    fn headers(pairs: &[(&'static str, &str)]) -> HeaderMap {
        pairs
            .iter()
            .map(|(name, value)| {
                (
                    axum::http::HeaderName::from_static(name),
                    value.parse().unwrap(),
                )
            })
            .collect()
    }

    #[test]
    fn request_hosts_drop_ports_and_case() {
        assert_eq!(
            request_hosts(&headers(&[("host", "Status.Example.com:8443")])),
            ["status.example.com"]
        );
        assert_eq!(
            request_hosts(&headers(&[
                ("host", "127.0.0.1:3000"),
                ("x-forwarded-host", "status.example.com, proxy.internal"),
            ])),
            ["127.0.0.1", "status.example.com"]
        );
        assert_eq!(
            request_hosts(&headers(&[
                ("host", "status.example.com"),
                ("x-forwarded-host", "status.example.com"),
            ])),
            ["status.example.com"]
        );
        assert!(request_hosts(&HeaderMap::new()).is_empty());
    }

    #[test]
    fn assets_are_files_but_not_pages() {
        for path in [
            "/_app/immutable/entry/start.js",
            "/favicon.png",
            "/robots.txt",
        ] {
            assert!(is_asset(path), "{path}");
        }
        for path in [
            "/",
            "/services/",
            "/login",
            "/index.html",
            "/404.html",
            "/status/acme/",
        ] {
            assert!(!is_asset(path), "{path}");
        }
    }

    #[tokio::test]
    async fn shell_is_served_with_the_given_status() {
        let dir = std::env::temp_dir().join(format!("stamon-shell-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let shell = dir.join("404.html");
        std::fs::write(&shell, "<html>app</html>").unwrap();

        let res = shell_response(&shell, StatusCode::OK, None).await;
        assert_eq!(res.status(), StatusCode::OK);
        assert_eq!(res.headers()[CONTENT_TYPE], "text/html; charset=utf-8");
        let body = to_bytes(res.into_body(), 1024).await.unwrap();
        assert_eq!(&body[..], b"<html>app</html>");

        let res = shell_response(&shell, StatusCode::NOT_FOUND, None).await;
        assert_eq!(res.status(), StatusCode::NOT_FOUND);

        std::fs::write(&shell, "<html><head><title>x</title></head></html>").unwrap();
        let res = shell_response(&shell, StatusCode::OK, Some("acme")).await;
        let body = to_bytes(res.into_body(), 1024).await.unwrap();
        assert_eq!(
            &body[..],
            br#"<html><head><meta name="stamon-status-page" content="acme"><title>x</title></head></html>"#
        );

        std::fs::remove_dir_all(&dir).unwrap();
        let missing = shell_response(&shell, StatusCode::OK, None).await;
        assert_eq!(missing.status(), StatusCode::NOT_FOUND);
    }
}
