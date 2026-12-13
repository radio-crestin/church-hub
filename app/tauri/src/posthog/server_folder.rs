//! The folder the sidecar keeps its database and `analytics.json` in,
//! resolved exactly as apps/server/src/utils/paths.ts does (`getDataDir`,
//! `getDatabasePath`), from the same environment the sidecar inherits. The
//! logs folder (logging.rs) is not this: a folder that differed here would
//! hide the user's answer from the shell.

use std::path::{Path, PathBuf};

const APP_FOLDER: &str = "church-hub";

/// Node's `os.homedir()`: HOME (USERPROFILE on Windows), else the OS's answer.
fn node_home(
    var: &impl Fn(&str) -> Option<String>,
    os: &str,
    os_home: Option<PathBuf>,
) -> Option<PathBuf> {
    let name = if os == "windows" {
        "USERPROFILE"
    } else {
        "HOME"
    };
    var(name).map(PathBuf::from).or(os_home)
}

/// Node's `dirname`: a bare file name lives in `.`, the working folder, which
/// the sidecar shares with the shell (server.rs sets none of its own).
fn database_folder(database: &str) -> PathBuf {
    match Path::new(database).parent() {
        Some(parent) if !parent.as_os_str().is_empty() => parent.to_path_buf(),
        _ => PathBuf::from("."),
    }
}

/// `env`: the environment; `review_dir`: the review build's own folder, which
/// the shell hands the sidecar as CHURCH_HUB_DATA_DIR (server.rs).
fn resolve(
    env: impl Fn(&str) -> Option<String>,
    os: &str,
    review_dir: Option<PathBuf>,
    os_home: Option<PathBuf>,
) -> Option<PathBuf> {
    // Unset and empty are alike, as `process.env.X ||` reads them.
    let var = |name: &str| env(name).filter(|value| !value.is_empty());
    if let Some(database) = var("DATABASE_PATH") {
        return Some(database_folder(&database));
    }
    if let Some(dir) = review_dir.or_else(|| var("CHURCH_HUB_DATA_DIR").map(PathBuf::from)) {
        return Some(dir);
    }
    let home = node_home(&var, os, os_home)?;
    let base = match os {
        "macos" => home.join("Library").join("Application Support"),
        "windows" => var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join("AppData").join("Roaming")),
        _ => home.join(".config"),
    };
    Some(base.join(APP_FOLDER))
}

/// This machine's home folder, as the server sees it.
pub fn home() -> Option<PathBuf> {
    let var = |name: &str| std::env::var(name).ok().filter(|value| !value.is_empty());
    node_home(&var, std::env::consts::OS, dirs::home_dir())
}

pub fn server_folder() -> Option<PathBuf> {
    resolve(
        |name| std::env::var(name).ok(),
        std::env::consts::OS,
        crate::review::data_dir(),
        dirs::home_dir(),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn folder(os: &str, vars: &[(&str, &str)], review_dir: Option<&str>) -> Option<PathBuf> {
        let env: HashMap<String, String> = vars
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect();
        resolve(
            |name| env.get(name).cloned(),
            os,
            review_dir.map(PathBuf::from),
            Some(PathBuf::from("/os-home")),
        )
    }

    fn path(parts: &[&str]) -> Option<PathBuf> {
        Some(parts.iter().collect())
    }

    #[test]
    fn macos_keeps_it_in_application_support() {
        let expected = path(&["/Users/ion", "Library", "Application Support", "church-hub"]);
        assert_eq!(folder("macos", &[("HOME", "/Users/ion")], None), expected);
    }

    #[test]
    fn windows_keeps_it_in_appdata() {
        let expected = path(&[r"D:\Roaming", "church-hub"]);
        assert_eq!(
            folder("windows", &[("APPDATA", r"D:\Roaming")], None),
            expected
        );
    }

    #[test]
    fn windows_without_appdata_uses_the_profile_folder() {
        let expected = path(&[r"C:\Users\Ion", "AppData", "Roaming", "church-hub"]);
        assert_eq!(
            folder("windows", &[("USERPROFILE", r"C:\Users\Ion")], None),
            expected
        );
    }

    #[test]
    fn linux_keeps_it_in_dot_config_whatever_xdg_says() {
        let vars = [("HOME", "/home/ion"), ("XDG_CONFIG_HOME", "/elsewhere")];
        assert_eq!(
            folder("linux", &vars, None),
            path(&["/home/ion", ".config", "church-hub"])
        );
    }

    #[test]
    fn falls_back_to_the_os_home_like_node() {
        assert_eq!(
            folder("linux", &[("HOME", "")], None),
            path(&["/os-home", ".config", "church-hub"])
        );
    }

    #[test]
    fn a_bare_database_file_name_lives_in_the_working_folder() {
        assert_eq!(
            folder("linux", &[("DATABASE_PATH", "app.db")], None),
            path(&["."])
        );
    }

    #[test]
    fn follows_the_servers_own_overrides() {
        let database = [
            ("DATABASE_PATH", "/data/church/app.db"),
            ("CHURCH_HUB_DATA_DIR", "/other"),
        ];
        assert_eq!(
            folder("linux", &database, Some("/review")),
            path(&["/data/church"])
        );
        let data_dir = [("CHURCH_HUB_DATA_DIR", "/other")];
        assert_eq!(folder("macos", &data_dir, None), path(&["/other"]));
        assert_eq!(
            folder("macos", &data_dir, Some("/review")),
            path(&["/review"])
        );
    }
}
