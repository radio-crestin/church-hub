//! The usage-data choices the server keeps in `analytics.json` next to its
//! database (apps/server/src/service/analytics/analyticsConfig.ts):
//! `{ enabled, installId, computerAnswer, computerDeviceId }`. The shell
//! reads it before every event, so an answer or a switch changed mid-session
//! counts at once, and never writes it: with no answer recorded, it sends
//! nothing.

use std::fs;
use std::path::Path;

use serde_json::Value;

pub const FILE_NAME: &str = "analytics.json";

/// Who the shell reports as, once allowed to.
#[derive(Debug, PartialEq)]
pub struct Consent {
    /// The church computer's random device id (PostHog's distinct_id).
    pub device_id: String,
    pub install_id: Option<String>,
}

fn text(saved: &Value, key: &str) -> Option<String> {
    let value = saved.get(key)?.as_str()?;
    (!value.is_empty()).then(|| value.to_string())
}

/// The computer's ids while its own user accepted and the installation's
/// switch is on; None otherwise, or when the choice can't be read.
pub fn consent(path: &Path) -> Option<Consent> {
    let saved: Value = serde_json::from_str(&fs::read_to_string(path).ok()?).ok()?;
    // Like the server: anything but an explicit `false` is on.
    let switch_on = saved.get("enabled") != Some(&Value::Bool(false));
    let accepted = saved.get("computerAnswer").and_then(Value::as_str) == Some("accepted");
    let device_id = text(&saved, "computerDeviceId")?;
    (switch_on && accepted).then(|| Consent {
        device_id,
        install_id: text(&saved, "installId"),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn saved(test: &str, contents: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("church-hub-consent-{}-{test}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join(FILE_NAME);
        fs::write(&path, contents).unwrap();
        path
    }

    #[test]
    fn reports_as_the_computer_once_it_accepted() {
        let path = saved(
            "accepted",
            r#"{ "enabled": true, "installId": "i1", "computerAnswer": "accepted", "computerDeviceId": "d1" }"#,
        );
        let expected = Consent {
            device_id: "d1".into(),
            install_id: Some("i1".into()),
        };
        assert_eq!(consent(&path), Some(expected));
    }

    #[test]
    fn sends_nothing_before_the_computer_answers() {
        let path = saved("unanswered", r#"{ "enabled": true, "installId": "i1" }"#);
        assert_eq!(consent(&path), None);
    }

    #[test]
    fn sends_nothing_once_declined() {
        let path = saved(
            "declined",
            r#"{ "enabled": true, "installId": "i1", "computerAnswer": "declined", "computerDeviceId": "d1" }"#,
        );
        assert_eq!(consent(&path), None);
    }

    #[test]
    fn sends_nothing_with_the_switch_off_even_after_accepting() {
        let path = saved(
            "switch-off",
            r#"{ "enabled": false, "computerAnswer": "accepted", "computerDeviceId": "d1" }"#,
        );
        assert_eq!(consent(&path), None);
    }

    #[test]
    fn sends_nothing_without_a_readable_choice() {
        let missing = std::env::temp_dir()
            .join("church-hub-consent-none")
            .join(FILE_NAME);
        assert_eq!(consent(&missing), None);
        for (test, broken) in [
            ("empty", ""),
            ("cut", r#"{ "computerAnswer": "accep"#),
            ("no-id", r#"{ "computerAnswer": "accepted" }"#),
            (
                "blank-id",
                r#"{ "computerAnswer": "accepted", "computerDeviceId": "" }"#,
            ),
        ] {
            assert_eq!(consent(&saved(test, broken)), None, "{broken:?}");
        }
    }
}
