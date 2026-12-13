//! Removes what could point at a person or a network from what the shell
//! sends, like the server's scrubForAnalytics.ts: the home folder (it holds
//! the computer's user name), web addresses' hosts and IP addresses (LAN
//! addresses included).

use std::sync::LazyLock;

use regex::Regex;
use serde_json::Value;

static ADDRESS: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"\b(?:https?|wss?)://[^\s/"'?#]+"#).unwrap());
static IPV4: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b").unwrap()
});

pub fn scrub_text(text: &str, home: Option<&str>) -> String {
    let without_home = match home.filter(|home| !home.is_empty()) {
        Some(home) => text.replace(home, "~"),
        None => text.to_string(),
    };
    let without_addresses = ADDRESS.replace_all(&without_home, "<address>");
    IPV4.replace_all(&without_addresses, "<ip>").into_owned()
}

/// The same scrub over every string in a JSON value.
pub fn scrub_value(value: Value, home: Option<&str>) -> Value {
    match value {
        Value::String(text) => Value::String(scrub_text(&text, home)),
        Value::Array(items) => items
            .into_iter()
            .map(|item| scrub_value(item, home))
            .collect(),
        Value::Object(map) => map
            .into_iter()
            .map(|(key, item)| (key, scrub_value(item, home)))
            .collect(),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn removes_the_home_folder_addresses_and_ips() {
        let text = "spawn /Users/maria/app failed: http://192.168.1.7:3000/health, peer 10.0.0.2";
        assert_eq!(
            scrub_text(text, Some("/Users/maria")),
            "spawn ~/app failed: <address>/health, peer <ip>"
        );
    }

    #[test]
    fn scrubs_every_string_and_keeps_the_rest() {
        let scrubbed = scrub_value(
            json!({ "message": "C:\\Users\\Ion\\x", "list": ["ws://pc.local"], "code": 1, "ip": null }),
            Some("C:\\Users\\Ion"),
        );
        assert_eq!(
            scrubbed,
            json!({ "message": "~\\x", "list": ["<address>"], "code": 1, "ip": null })
        );
    }
}
