//! What every file dialog command reads from its IPC request: a JSON header
//! (percent-encoded, as headers are ASCII) and, for saves, the bytes.

use std::path::{Path, PathBuf};

use serde::de::DeserializeOwned;
use tauri::ipc::{InvokeBody, Request};

/// Larger than any song, presentation or library export the app makes.
pub const MAX_BYTES: usize = 512 * 1024 * 1024;

/// The request's JSON from `header`.
pub fn header_json<T: DeserializeOwned>(request: &Request<'_>, header: &str) -> Result<T, String> {
    let value = request
        .headers()
        .get(header)
        .and_then(|value| value.to_str().ok())
        .ok_or_else(|| format!("the {header} request is missing"))?;
    let json = percent_encoding::percent_decode_str(value)
        .decode_utf8()
        .map_err(|e| format!("the {header} request is not UTF-8: {e}"))?;
    serde_json::from_str(&json).map_err(|e| format!("bad {header} request: {e}"))
}

/// The body's bytes: raw, or a JSON array of them when the window's IPC fell
/// back to postMessage, which serializes the body. At most `MAX_BYTES`.
pub fn body_bytes(body: &InvokeBody) -> Result<Vec<u8>, String> {
    let bytes: Vec<u8> = match body {
        InvokeBody::Raw(bytes) => bytes.clone(),
        InvokeBody::Json(value @ serde_json::Value::Array(_)) => {
            serde_json::from_value(value.clone()).map_err(|e| format!("bad file bytes: {e}"))?
        }
        InvokeBody::Json(_) => return Err("the file's bytes are missing".into()),
    };
    if bytes.is_empty() || bytes.len() > MAX_BYTES {
        return Err(format!("{} bytes can't be saved", bytes.len()));
    }
    Ok(bytes)
}

/// File types a filter may offer: a few letters or digits each.
pub fn validate_extensions(extensions: &[String]) -> Result<(), String> {
    let valid = |ext: &String| {
        (1..=10).contains(&ext.len()) && ext.chars().all(|c| c.is_ascii_alphanumeric())
    };
    if !extensions.iter().all(valid) {
        return Err(format!("bad file types: {extensions:?}"));
    }
    Ok(())
}

/// The folder a dialog opens in (the one used last), if it still exists.
pub fn existing_dir(directory: Option<&str>) -> Option<PathBuf> {
    directory
        .map(PathBuf::from)
        .filter(|dir| Path::new(dir).is_dir())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn takes_the_bytes_from_either_ipc() {
        assert_eq!(
            body_bytes(&InvokeBody::Raw(vec![37, 80])).unwrap(),
            vec![37, 80]
        );
        let json = InvokeBody::Json(serde_json::json!([37, 80]));
        assert_eq!(body_bytes(&json).unwrap(), vec![37, 80]);
        assert!(body_bytes(&InvokeBody::Json(serde_json::json!({}))).is_err());
        assert!(body_bytes(&InvokeBody::Raw(vec![])).is_err());
    }

    #[test]
    fn refuses_odd_file_types() {
        let exts = |list: &[&str]| list.iter().map(|e| e.to_string()).collect::<Vec<_>>();
        assert!(validate_extensions(&exts(&["pdf", "docx"])).is_ok());
        assert!(validate_extensions(&exts(&["p/df"])).is_err());
        assert!(validate_extensions(&exts(&[""])).is_err());
    }
}
