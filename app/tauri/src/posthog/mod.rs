//! The desktop shell's PostHog reports (`app_started`, crashes and errors),
//! under the rules the client and server follow (docs/privacy-policy.md):
//! nothing is sent before the church computer's own user accepted, nor while
//! the installation's switch is off; the computer's random device id is the
//! distinct id; no IP, no location lookup, no person profile; secrets,
//! addresses and this machine's names scrubbed from every text.

mod consent;
mod scrub;
mod server_folder;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, OnceLock};
use std::time::Duration;

use serde_json::{json, Value};

use consent::Consent;
use scrub::Known;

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
    known: Known,
}

static CONFIG: OnceLock<Config> = OnceLock::new();

/// This machine's home folder (as the server sees it), computer and user name.
fn machine_secrets() -> Known {
    let home = server_folder::home().map(|home| home.to_string_lossy().into_owned());
    let user = std::env::var("USER")
        .or_else(|_| std::env::var("USERNAME"))
        .ok();
    Known {
        paths: home.into_iter().collect(),
        names: [Some(tauri_plugin_os::hostname()), user]
            .into_iter()
            .flatten()
            .collect(),
    }
}

/// Starts reporting when the shell runs its own sidecar. Not in the phone
/// apps: a phone has no local server or analytics.json, and a device sends
/// nothing until it knows its user's answer. Not under `tauri dev` either:
/// the dev server keeps its answer in app/data, not in this computer's folder.
pub fn start(version: &str) {
    if cfg!(mobile) || cfg!(debug_assertions) {
        return;
    }
    let Some(folder) = server_folder::server_folder() else {
        return;
    };
    let _ = CONFIG.set(Config {
        project_token: project_token(),
        endpoint: format!("{}/i/v0/e/", host().trim_end_matches('/')),
        consent_file: folder.join(consent::FILE_NAME),
        release: format!("church-hub@{version}"),
        known: machine_secrets(),
    });
}

/// Sent with every shell event, as the server sends its own (posthog.ts).
fn base_properties(cfg: &Config, consent: &Consent) -> Value {
    json!({
        "install_id": consent.install_id,
        "component": "tauri",
        "runtime": "tauri",
        "release": cfg.release,
        "environment": "production",
        "$os": std::env::consts::OS,
        "$process_person_profile": false,
        "$ip": null,
        "$geoip_disable": true,
    })
}

fn build_payload(cfg: &Config, consent: &Consent, event: &str, own: Value) -> Value {
    let mut properties = scrub::scrub_value(own, &cfg.known);
    if !properties.is_object() {
        properties = json!({});
    }
    if let (Some(map), Value::Object(base)) =
        (properties.as_object_mut(), base_properties(cfg, consent))
    {
        map.extend(base);
    }
    json!({
        "api_key": cfg.project_token,
        "event": event,
        "distinct_id": consent.device_id,
        "properties": properties,
    })
}

/// Where to send the event and what, or None while the user doesn't let us.
fn consented(event: &str, own: Value) -> Option<(String, Value)> {
    let cfg = CONFIG.get()?;
    let consent = consent::consent(&cfg.consent_file)?;
    Some((
        cfg.endpoint.clone(),
        build_payload(cfg, &consent, event, own),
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

/// Set while a panic is being reported: a panic in the report itself
/// (on its own thread) is not reported again.
static REPORTING_PANIC: AtomicBool = AtomicBool::new(false);
const PANIC_SEND_TIMEOUT: Duration = Duration::from_secs(2);

/// Sends a panic before the app goes down. It runs in the panic hook, where
/// any further panic aborts at once (catch_unwind can't stop that there), so
/// nothing on this thread may panic: no unwraps, a thread built with
/// `Builder::spawn`, and the request sent from that thread, because
/// reqwest's blocking client panics inside a tokio runtime, which the
/// panicking thread may be. Waits for it a bounded time.
pub fn capture_panic_blocking(message: &str) {
    if REPORTING_PANIC.swap(true, Ordering::SeqCst) {
        return;
    }
    if let Some((url, payload)) = consented("$exception", exception("Panic", message, "fatal")) {
        send_and_wait(url, payload);
    }
    REPORTING_PANIC.store(false, Ordering::SeqCst);
}

fn send_and_wait(url: String, payload: Value) {
    let (sent, done) = mpsc::channel();
    let sender = std::thread::Builder::new()
        .name("posthog-panic".into())
        .spawn(move || {
            let _ = std::panic::catch_unwind(|| post_blocking(&url, &payload));
            let _ = sent.send(());
        });
    if sender.is_ok() {
        let _ = done.recv_timeout(PANIC_SEND_TIMEOUT + Duration::from_secs(1));
    }
}

fn post_blocking(url: &str, payload: &Value) {
    let Ok(client) = reqwest::blocking::Client::builder()
        .timeout(PANIC_SEND_TIMEOUT)
        .build()
    else {
        return;
    };
    let _ = client.post(url).json(payload).send();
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
            known: Known {
                paths: vec!["/srv/maria".into()],
                names: vec!["MARIA-PC".into()],
            },
        }
    }

    #[test]
    fn a_panic_report_never_panics_inside_a_tokio_runtime() {
        // reqwest's blocking client, built here, would panic; its own thread does not.
        tauri::async_runtime::block_on(async {
            send_and_wait("http://127.0.0.1:9/i/v0/e/".into(), json!({}));
        });
    }

    #[test]
    fn every_event_is_anonymous_and_scrubbed() {
        let consent = Consent {
            device_id: "device-1".into(),
            install_id: Some("install-1".into()),
        };
        let own = json!({
            "$exception_message": "no /srv/maria/x on MARIA-PC at 192.168.1.7 ?token=abc",
            "$ip": "1.2.3.4",
        });
        let payload = build_payload(&config(), &consent, "$exception", own);
        assert_eq!(payload["distinct_id"], "device-1");
        let properties = &payload["properties"];
        assert_eq!(
            properties["$exception_message"],
            "no ~/x on <name> at <ip> ?token=<redacted>"
        );
        assert_eq!(properties["$ip"], Value::Null);
        assert_eq!(properties["$geoip_disable"], true);
        assert_eq!(properties["$process_person_profile"], false);
        assert_eq!(properties["install_id"], "install-1");
        assert_eq!(properties["component"], "tauri");
        assert_eq!(properties["release"], "church-hub@1.2.3");
    }
}
