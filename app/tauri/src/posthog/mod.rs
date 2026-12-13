//! The desktop shell's PostHog reports (`app_started`, crashes and errors),
//! under the rules the client and server follow (docs/privacy-policy.md):
//! nothing is sent while "Share anonymous usage data" is off or unknown; the
//! installation's random id is the distinct id; no IP, no location lookup,
//! no person profile; home folder and addresses scrubbed from every text.

mod consent;
mod scrub;

use std::path::PathBuf;
use std::sync::OnceLock;
use std::time::Duration;

use serde_json::{json, Value};

const DEFAULT_PROJECT_TOKEN: &str = "phc_x4iC8SNTkLtxooGYmbz6v3nFjYE2v6wXaNgZVHNaxatK";
const DEFAULT_HOST: &str = "https://eu.i.posthog.com";

/// The project the shell, its server and its windows all report to.
pub fn project_token() -> String {
    std::env::var("VITE_PUBLIC_POSTHOG_PROJECT_TOKEN")
        .unwrap_or_else(|_| DEFAULT_PROJECT_TOKEN.to_string())
}

pub fn host() -> String {
    std::env::var("VITE_PUBLIC_POSTHOG_HOST").unwrap_or_else(|_| DEFAULT_HOST.to_string())
}

struct Config {
    project_token: String,
    endpoint: String,
    consent_file: PathBuf,
    release: String,
    home: Option<String>,
}

static CONFIG: OnceLock<Config> = OnceLock::new();

/// Starts reporting on computers. The phone apps' shell never does: a phone
/// has no local server or analytics.json to learn the user's choice from,
/// and a new device sends nothing until it knows it. When the shell starts
/// before the server ever has, it records the server's default choice.
pub fn start(version: &str) {
    if cfg!(mobile) {
        return;
    }
    let Some(data_dir) = crate::logging::data_dir() else {
        return;
    };
    let consent_file = consent::consent_file(&data_dir);
    if let Err(err) = consent::create_if_missing(&consent_file) {
        crate::logging::log_line("WARN", &format!("[posthog] no usage-data choice: {err}"));
    }
    let _ = CONFIG.set(Config {
        project_token: project_token(),
        endpoint: format!("{}/i/v0/e/", host().trim_end_matches('/')),
        consent_file,
        release: format!("church-hub@{version}"),
        home: dirs::home_dir().map(|home| home.to_string_lossy().into_owned()),
    });
}

/// Sent with every shell event, as the server sends its own (posthog.ts).
fn base_properties(cfg: &Config, install_id: &str) -> Value {
    json!({
        "install_id": install_id,
        "component": "tauri",
        "runtime": "tauri",
        "release": cfg.release,
        "environment": if cfg!(debug_assertions) { "development" } else { "production" },
        "$os": std::env::consts::OS,
        "$process_person_profile": false,
        "$ip": null,
        "$geoip_disable": true,
    })
}

fn build_payload(cfg: &Config, install_id: &str, event: &str, own: Value) -> Value {
    let mut properties = scrub::scrub_value(own, cfg.home.as_deref());
    if !properties.is_object() {
        properties = json!({});
    }
    if let (Some(map), Value::Object(base)) =
        (properties.as_object_mut(), base_properties(cfg, install_id))
    {
        map.extend(base);
    }
    json!({
        "api_key": cfg.project_token,
        "event": event,
        "distinct_id": install_id,
        "properties": properties,
    })
}

/// Where to send the event and what, or None while the user doesn't let us.
fn consented(event: &str, own: Value) -> Option<(String, Value)> {
    let cfg = CONFIG.get()?;
    let install_id = consent::consented_install_id(&cfg.consent_file)?;
    Some((
        cfg.endpoint.clone(),
        build_payload(cfg, &install_id, event, own),
    ))
}

pub fn capture_event(event: &str, props: Value) {
    let Some((url, payload)) = consented(event, props) else {
        return;
    };
    // fire-and-forget; we don't await
    tauri::async_runtime::spawn(async move {
        let Ok(client) = reqwest::Client::builder()
            .timeout(Duration::from_secs(5))
            .build()
        else {
            return;
        };
        let _ = client.post(url).json(&payload).send().await;
    });
}

fn exception(exc_type: &str, message: &str, level: &str) -> Value {
    json!({
        "$exception_type": exc_type,
        "$exception_message": message,
        "$exception_level": level,
    })
}

/// Non-blocking `$exception` for recoverable errors (sidecar crash, shutdown
/// failure, port-cleanup failure, etc.), next to the server's and client's.
pub fn capture_exception(exc_type: &str, message: &str) {
    capture_event("$exception", exception(exc_type, message, "error"));
}

/// Synchronous capture used inside panic hooks — must complete before abort.
pub fn capture_panic_blocking(message: &str) {
    let Some((url, payload)) = consented("$exception", exception("Panic", message, "fatal")) else {
        return;
    };
    let Ok(client) = reqwest::blocking::Client::builder()
        .timeout(Duration::from_secs(2))
        .build()
    else {
        return;
    };
    let _ = client.post(url).json(&payload).send();
}

#[cfg(test)]
mod tests {
    use super::*;

    fn config() -> Config {
        Config {
            project_token: "phc_test".into(),
            endpoint: String::new(),
            consent_file: PathBuf::new(),
            release: "church-hub@1.2.3".into(),
            home: Some("/Users/maria".into()),
        }
    }

    #[test]
    fn every_event_is_anonymous_and_scrubbed() {
        let own =
            json!({ "$exception_message": "no /Users/maria/x at 192.168.1.7", "$ip": "1.2.3.4" });
        let payload = build_payload(&config(), "install-1", "$exception", own);
        assert_eq!(payload["distinct_id"], "install-1");
        let properties = &payload["properties"];
        assert_eq!(properties["$exception_message"], "no ~/x at <ip>");
        assert_eq!(properties["$ip"], Value::Null);
        assert_eq!(properties["$geoip_disable"], true);
        assert_eq!(properties["$process_person_profile"], false);
        assert_eq!(properties["install_id"], "install-1");
        assert_eq!(properties["component"], "tauri");
        assert_eq!(properties["release"], "church-hub@1.2.3");
    }
}
