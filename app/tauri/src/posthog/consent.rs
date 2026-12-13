//! The user's "Share anonymous usage data" choice, as the server keeps it in
//! `analytics.json` next to the database (apps/server/src/service/analytics/
//! analyticsConfig.ts): `{ "enabled": bool, "installId": "<random uuid>" }`.
//! The server writes it whenever the setting changes; the shell reads it
//! before every event, so a choice made mid-session counts at once.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde_json::{json, Value};

pub const FILE_NAME: &str = "analytics.json";

/// The file inside the data folder: the server's `dirname(app.db)`.
pub fn consent_file(data_dir: &Path) -> PathBuf {
    data_dir.join(FILE_NAME)
}

/// The installation's random id while the user lets us send usage data;
/// None when they turned it off or the choice can't be read.
pub fn consented_install_id(path: &Path) -> Option<String> {
    let saved: Value = serde_json::from_str(&fs::read_to_string(path).ok()?).ok()?;
    let install_id = saved
        .get("installId")?
        .as_str()
        .filter(|id| !id.is_empty())?;
    // Like the server: anything but an explicit `false` is on.
    let enabled = saved.get("enabled") != Some(&Value::Bool(false));
    enabled.then(|| install_id.to_string())
}

/// Writes the server's default (on, with a fresh random id) when no choice is
/// recorded yet, as the server does on its first start. The file appears
/// whole or not at all, and a file the server wrote meanwhile is never
/// replaced: a hard link fails when its target exists.
pub fn create_if_missing(path: &Path) -> io::Result<()> {
    if path.exists() {
        return Ok(());
    }
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir)?;
    }
    let draft = path.with_extension(format!("json.{}.tmp", std::process::id()));
    let fresh = json!({ "enabled": true, "installId": uuid::Uuid::new_v4().to_string() });
    fs::write(&draft, serde_json::to_string_pretty(&fresh)?)?;
    let linked = fs::hard_link(&draft, path);
    let _ = fs::remove_file(&draft);
    match linked {
        Err(err) if err.kind() == io::ErrorKind::AlreadyExists => Ok(()),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch_file(test: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("church-hub-consent-{}-{test}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        consent_file(&dir)
    }

    #[test]
    fn reads_the_install_id_while_sharing_is_on() {
        let path = scratch_file("on");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, r#"{ "enabled": true, "installId": "abc" }"#).unwrap();
        assert_eq!(consented_install_id(&path), Some("abc".to_string()));
    }

    #[test]
    fn sends_nothing_once_sharing_is_off() {
        let path = scratch_file("off");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, r#"{ "enabled": false, "installId": "abc" }"#).unwrap();
        assert_eq!(consented_install_id(&path), None);
    }

    #[test]
    fn sends_nothing_without_a_readable_choice() {
        let path = scratch_file("unreadable");
        assert_eq!(consented_install_id(&path), None);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        for broken in [
            "",
            "{ \"enabled\": tr",
            r#"{ "enabled": true }"#,
            r#"{ "installId": "" }"#,
        ] {
            fs::write(&path, broken).unwrap();
            assert_eq!(consented_install_id(&path), None, "{broken:?}");
        }
    }

    #[test]
    fn a_missing_enabled_flag_counts_as_on_like_the_server() {
        let path = scratch_file("no-flag");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, r#"{ "installId": "abc" }"#).unwrap();
        assert_eq!(consented_install_id(&path), Some("abc".to_string()));
    }

    #[test]
    fn creates_the_default_choice_with_a_random_id() {
        let path = scratch_file("create");
        create_if_missing(&path).unwrap();
        let id = consented_install_id(&path).expect("on by default");
        assert!(uuid::Uuid::parse_str(&id).is_ok(), "{id}");
        let leftovers = fs::read_dir(path.parent().unwrap()).unwrap().count();
        assert_eq!(leftovers, 1, "no draft left behind");
    }

    #[test]
    fn never_replaces_a_recorded_choice() {
        let path = scratch_file("keep");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        let recorded = r#"{ "enabled": false, "installId": "abc" }"#;
        fs::write(&path, recorded).unwrap();
        create_if_missing(&path).unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), recorded);
    }
}
