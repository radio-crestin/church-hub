//! Takes out of what the shell sends anything that could point at a person,
//! a church or a way in: the same rules as the client's and server's
//! scrubSecrets.ts (apps/server/src/service/analytics/scrubSecrets.ts), plus
//! this machine's home folder, computer and user name. The regex crate runs
//! in linear time, so the rules keep their unbounded forms; a long text is
//! scrubbed over a window, then cut, as in the TypeScript rules.

use std::sync::LazyLock;

use regex::{Captures, Regex};
use serde_json::Value;

/// Path separators as messages print them: `/`, `\`, `\\` (JSON, `{:?}`), in any run.
const SEPARATOR: &str = r"[\\/]+";

/// Longer texts are cut to this, after the scrub, with TRUNCATED at the end.
const MAX_TEXT: usize = 8 * 1024;
const TRUNCATED: &str = "…<truncated>";
/// Scrubbed past the cut, so a secret or an email across it is seen whole.
const WINDOW: usize = MAX_TEXT + 256;

/// A name that holds a secret, in any case or style: `deviceToken`, `auth_token`, `x-api-key`.
const SECRET_NAME: &str = "token|secret|password|passwd|pwd|api[_-]?key|authorization|cookie|credential|passphrase|private[_-]?key";

static SECRET_KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!("(?i){SECRET_NAME}")).unwrap());

/// One scrub step over a text.
type Rule = Box<dyn Fn(&str) -> String + Send + Sync>;

fn replace(pattern: &str, replacement: &'static str) -> Rule {
    let regex = Regex::new(pattern).unwrap();
    Box::new(move |text| regex.replace_all(text, replacement).into_owned())
}

static RULES: LazyLock<Vec<Rule>> = LazyLock::new(|| {
    vec![
        // Sign-in links: /api/auth/user/<token>
        replace(
            r#"(?i)/api/auth/user/[^\s/?#"'<>]+"#,
            "/api/auth/user/<redacted>",
        ),
        // Relay rooms, listener and song links: /signal/<secret>/check, /listen/<secret>, /song/<link>
        replace(
            r#"(?i)/(signal|listen|song)/[^\s/?#"'<>]+"#,
            "/${1}/<redacted>",
        ),
        // Values in query strings and fragments: ?token=, ?s=, #t=, #g=, #c=, #remote=, …
        replace(r#"([?#&][\w.-]+=)[^&#\s"'<>]*"#, "${1}<redacted>"),
        replace(r"(?i)\b(Bearer|Basic)\s+[\w.~+/=-]+", "${1} <redacted>"),
        Box::new(redact_secret_values),
        replace(
            r"\b(?:sk|pk|rk)-[\w-]{16,}|\bAIza[\w-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b",
            "<key>",
        ),
        replace(r#"\b(?:https?|wss?)://[^\s/"'?#]+"#, "<address>"),
        replace(
            r#"[^\s@"'<>(),;:]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}\b"#,
            "<email>",
        ),
        replace(
            r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b",
            "<ip>",
        ),
        replace(
            r"(?i)\b(?:[0-9a-f]{1,4}:){7}[0-9a-f]{1,4}\b|\b(?:[0-9a-f]{1,4}:){1,6}:(?:[0-9a-f]{1,4}(?::[0-9a-f]{1,4}){0,5})?",
            "<ip>",
        ),
        replace(r#"(?i)\b[a-z]:[\\/]+Users[\\/]+[^\\/\s"']+"#, "~"),
        replace(r#"/(?:Users|home)/[^/\s"']+"#, "~"),
        Box::new(redact_random_runs),
    ]
});

/// Names whose whole value is the secret, to the end of the line: every cookie pair, any Authorization scheme.
static WHOLE_LINE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("(?i)cookie|authorization").unwrap());

/// A name holding a secret word and what joins it to its value (`:`, `=`,
/// quotes, escaped JSON's `\"`); group 2 opens a quoted value.
static SECRET_NAME_JOINT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(&format!(
        r#"(?i)\b([\w-]*?(?:{SECRET_NAME})[\w-]*)\\?["']?\s*[:=]\s*(\\?["']?)"#
    ))
    .unwrap()
});

static DOUBLE_QUOTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^(?:[^"\\\r\n]|\\.)*"#).unwrap());
static SINGLE_QUOTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^(?:[^'\\\r\n]|\\.)*"#).unwrap());
static ESCAPED_QUOTED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[^\\\r\n]*").unwrap());
static TO_LINE_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[^\r\n]*").unwrap());
static WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"^[^\s"',;&]+"#).unwrap());

/// How long the value at the start of `rest` is: to its closing quote, the line's end, or the word's.
fn value_len(rest: &str, quote: &str, name: &str) -> usize {
    let value: &Regex = match quote {
        "\"" => &DOUBLE_QUOTED,
        "'" => &SINGLE_QUOTED,
        "\\\"" | "\\'" => &ESCAPED_QUOTED,
        _ if WHOLE_LINE.is_match(name) => &TO_LINE_END,
        _ => &WORD,
    };
    value.find(rest).map_or(0, |found| found.end())
}

/// name: value and name=value secrets, as headers, JSON (escaped too) and
/// settings print them, whatever the name's length and spacing.
fn redact_secret_values(text: &str) -> String {
    let mut scrubbed = String::with_capacity(text.len());
    let (mut copied, mut at) = (0, 0);
    while let Some(found) = SECRET_NAME_JOINT.captures_at(text, at) {
        let start = found.get(0).map_or(at, |joint| joint.end());
        let len = value_len(&text[start..], &found[2], &found[1]);
        if len == 0 {
            at = start;
            continue;
        }
        scrubbed.push_str(&text[copied..start]);
        scrubbed.push_str("<redacted>");
        copied = start + len;
        at = copied;
    }
    scrubbed.push_str(&text[copied..]);
    scrubbed
}

/// A run of 20 or more id characters: a token, a hash, a secret path, when it holds letters and digits.
static LONG_RUN: LazyLock<Regex> = LazyLock::new(|| Regex::new("[A-Za-z0-9_-]{20,}").unwrap());
/// A built file's name (`WebSocketContext-B9xk2Lq1.js`): code, not a secret.
static CODE_FILE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\.(?:m?js|cjs|css|map|wasm|tsx?)\b").unwrap());

/// Random-looking runs, in addresses and text alike (`/churches/<id>-<secret>/`).
fn redact_random_runs(text: &str) -> String {
    LONG_RUN
        .replace_all(text, |found: &Captures| {
            let run = &found[0];
            let after = &text[found.get(0).map_or(0, |m| m.end())..];
            let random = run.bytes().any(|b| b.is_ascii_digit())
                && run.bytes().any(|b| b.is_ascii_alphabetic());
            if random && !CODE_FILE.is_match(after) {
                "<redacted>".to_string()
            } else {
                run.to_string()
            }
        })
        .into_owned()
}

/// What only this machine knows: its home folder, its computer and user name.
#[derive(Default)]
pub struct Known {
    pub paths: Vec<String>,
    pub names: Vec<String>,
}

/// A folder, whatever its case and separators; None for an empty or root one.
fn path_pattern(path: &str) -> Option<Regex> {
    let parts: Vec<String> = path
        .split(['/', '\\'])
        .filter(|part| !part.is_empty())
        .map(regex::escape)
        .collect();
    if parts.is_empty() {
        return None;
    }
    let leading = if path.starts_with(['/', '\\']) {
        SEPARATOR
    } else {
        ""
    };
    Regex::new(&format!("(?i){leading}{}", parts.join(SEPARATOR))).ok()
}

/// A computer or user name, as a whole word; shorter ones would hit ordinary words.
fn name_pattern(name: &str) -> Option<Regex> {
    (name.chars().count() >= 3)
        .then(|| Regex::new(&format!(r"(?i)\b{}\b", regex::escape(name))).ok())
        .flatten()
}

fn known_rules(known: &Known) -> Vec<(Regex, &'static str)> {
    let paths = known
        .paths
        .iter()
        .filter_map(|path| path_pattern(path).map(|re| (re, "~")));
    let names = known
        .names
        .iter()
        .filter_map(|name| name_pattern(name).map(|re| (re, "<name>")));
    paths.chain(names).collect()
}

/// The longest start of `text` of at most `max` bytes, on a character boundary.
fn head(text: &str, max: usize) -> &str {
    if text.len() <= max {
        return text;
    }
    let end = (0..=max)
        .rev()
        .find(|&i| text.is_char_boundary(i))
        .unwrap_or(0);
    &text[..end]
}

/// A character a secret, an email or an address can hold: a cut through such a run drops it.
fn is_token_char(c: char) -> bool {
    !c.is_whitespace() && !"\"'<>()[]{},;&".contains(c)
}

/// Cut to MAX_TEXT, without the last word-like run, which the cut (or the window) may have split.
fn cut(scrubbed: &str) -> String {
    let kept = head(scrubbed, MAX_TEXT).trim_end_matches(is_token_char);
    format!("{kept}{TRUNCATED}")
}

/// The text scrubbed; a longer one scrubbed over WINDOW, then cut.
pub fn scrub_text(text: &str, known: &Known) -> String {
    let known_scrubbed = known_rules(known).iter().fold(
        head(text, WINDOW).to_string(),
        |scrubbed, (pattern, replacement)| {
            pattern.replace_all(&scrubbed, *replacement).into_owned()
        },
    );
    let scrubbed = RULES
        .iter()
        .fold(known_scrubbed, |scrubbed, rule| rule(&scrubbed));
    if text.len() > MAX_TEXT {
        cut(&scrubbed)
    } else {
        scrubbed
    }
}

/// The same scrub over every string in a JSON value; a text under a secret's name goes whole.
pub fn scrub_value(value: Value, known: &Known) -> Value {
    match value {
        Value::String(text) => Value::String(scrub_text(&text, known)),
        Value::Array(items) => items
            .into_iter()
            .map(|item| scrub_value(item, known))
            .collect(),
        Value::Object(map) => map
            .into_iter()
            .map(|(key, item)| {
                let item = match item {
                    Value::String(_) if SECRET_KEY.is_match(&key) => "<redacted>".into(),
                    other => scrub_value(other, known),
                };
                (key, item)
            })
            .collect(),
        other => other,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn scrub(text: &str) -> String {
        scrub_text(text, &Known::default())
    }

    fn with_home(text: &str, home: &str) -> String {
        let known = Known {
            paths: vec![home.into()],
            names: vec![],
        };
        scrub_text(text, &known)
    }

    #[test]
    fn removes_the_home_folder_whatever_its_case_and_separators() {
        assert_eq!(with_home("at /srv/Maria/app", "/srv/maria"), "at ~/app");
        assert_eq!(with_home(r"at D:\Data\Ion\x", r"D:\Data\Ion"), r"at ~\x");
        assert_eq!(
            with_home(r#"path: "D:\\Data\\Ion\\x""#, r"D:\Data\Ion"),
            r#"path: "~\\x""#
        );
        assert_eq!(with_home("at d:/data/ion/x", r"D:\Data\Ion"), "at ~/x");
    }

    #[test]
    fn skips_an_empty_or_root_home() {
        assert_eq!(with_home("/var/log/x", ""), "/var/log/x");
        assert_eq!(with_home("/var/log/x", "/"), "/var/log/x");
    }

    #[test]
    fn removes_any_user_folder() {
        assert_eq!(scrub(r"C:\Users\Ion\AppData"), r"~\AppData");
        assert_eq!(scrub(r"c:\\users\\Ion\\x"), r"~\\x");
        assert_eq!(scrub("C:/Users/Ion/x"), "~/x");
        assert_eq!(scrub("/Users/maria/Library"), "~/Library");
        assert_eq!(scrub("/home/maria/.config"), "~/.config");
    }

    #[test]
    fn removes_the_computer_and_user_name() {
        let known = Known {
            paths: vec![],
            names: vec!["MARIA-PC".into(), "maria".into(), "io".into()],
        };
        assert_eq!(
            scrub_text("maria-pc.local said maria io", &known),
            "<name>.local said <name> io"
        );
    }

    #[test]
    fn removes_tokens_from_links() {
        assert_eq!(
            scrub("open /join#t=abc123&x=1"),
            "open /join#t=<redacted>&x=<redacted>"
        );
        assert_eq!(
            scrub("/screen#g=g1 #c=c2 #remote=r3"),
            "/screen#g=<redacted> #c=<redacted> #remote=<redacted>"
        );
        assert_eq!(
            scrub("/api/x?token=abc&s=def"),
            "/api/x?token=<redacted>&s=<redacted>"
        );
        assert_eq!(
            scrub("GET /api/auth/user/tok_9f8e?x"),
            "GET /api/auth/user/<redacted>?x"
        );
    }

    #[test]
    fn removes_relay_listener_and_song_link_secrets() {
        assert_eq!(
            scrub("GET https://relay.example/signal/sigS9/check failed"),
            "GET <address>/signal/<redacted>/check failed"
        );
        assert_eq!(
            scrub("open /listen/h1abcdef now"),
            "open /listen/<redacted> now"
        );
        assert_eq!(scrub("/song/lnk123?s=x"), "/song/<redacted>?s=<redacted>");
    }

    #[test]
    fn removes_credentials_and_keys() {
        assert_eq!(
            scrub("Authorization: Bearer eyJ.abc-def"),
            "Authorization: <redacted>"
        );
        assert_eq!(
            scrub("password=hunter2; cookie: sid=1"),
            "password=<redacted>; cookie: <redacted>"
        );
        assert_eq!(
            scrub(r#"{"api_key":"k-123"}"#),
            r#"{"api_key":"<redacted>"}"#
        );
        assert_eq!(scrub("key sk-abcdefghijklmnopqrstu"), "key <key>");
    }

    #[test]
    fn removes_secrets_under_any_name_and_style() {
        assert_eq!(scrub("deviceToken: dt9a8b"), "deviceToken: <redacted>");
        assert_eq!(scrub("auth_token=at1b2c"), "auth_token=<redacted>");
        assert_eq!(
            scrub(r#"{"session_token":"st3c4d"}"#),
            r#"{"session_token":"<redacted>"}"#
        );
        assert_eq!(scrub("newPassword=np5e6f"), "newPassword=<redacted>");
        assert_eq!(scrub("x-api-key: xk7g8h"), "x-api-key: <redacted>");
        assert_eq!(
            scrub_value(
                json!({ "deviceToken": "dt9a8b", "nested": { "refresh_token": "r1", "ok": "fine", "apiKeyConfigured": true } }),
                &Known::default(),
            ),
            json!({ "deviceToken": "<redacted>", "nested": { "refresh_token": "<redacted>", "ok": "fine", "apiKeyConfigured": true } })
        );
    }

    #[test]
    fn removes_emails_addresses_and_ips() {
        assert_eq!(scrub("from ion.pop@example.ro"), "from <email>");
        assert_eq!(scrub("http://192.168.1.7:3000/health"), "<address>/health");
        assert_eq!(
            scrub("peer 10.0.0.2 and fe80::1c2:3d and 2001:db8:0:0:0:0:2:1"),
            "peer <ip> and <ip> and <ip>"
        );
    }

    #[test]
    fn redacts_escaped_json_quoted_values_cookies_and_any_authorization() {
        assert_eq!(
            scrub(r#"{\"deviceToken\":\"abc\"}"#),
            r#"{\"deviceToken\":\"<redacted>\"}"#
        );
        assert_eq!(
            scrub(r#""newPassword":"correct horse, battery staple""#),
            r#""newPassword":"<redacted>""#
        );
        assert_eq!(scrub("Cookie: a=1; b=2; c=3"), "Cookie: <redacted>");
        assert_eq!(
            scrub("Set-Cookie: sid=xyz; Path=/; HttpOnly\nnext line stays"),
            "Set-Cookie: <redacted>\nnext line stays"
        );
        assert_eq!(
            scrub(r#"Authorization: Digest username="ion", nonce="n1""#),
            "Authorization: <redacted>"
        );
        assert_eq!(
            scrub("Authorization: Token abc123"),
            "Authorization: <redacted>"
        );
    }

    #[test]
    fn redacts_random_looking_runs_in_paths_and_text() {
        let church = "AbCdEfGh12345678-Zx9yW8vU7tS6rQ5pO4nM3lK2jI1hG0fEdCbA_-zYxWv";
        assert_eq!(
            scrub(&format!(
                "GET https://r2.example/churches/{church}/snapshots/1.json.gz"
            )),
            "GET <address>/churches/<redacted>/snapshots/1.json.gz"
        );
        assert_eq!(
            scrub("session a1B2c3D4e5F6g7H8i9J0k ended"),
            "session <redacted> ended"
        );
        assert_eq!(
            scrub("at WebSocketContext-B9xk2Lq1Zz8aaa9bbbb.js:12:3 in useAnalyticsConsentHookWithFallback"),
            "at WebSocketContext-B9xk2Lq1Zz8aaa9bbbb.js:12:3 in useAnalyticsConsentHookWithFallback"
        );
    }

    #[test]
    fn redacts_after_any_name_length_and_any_spaces() {
        let name = format!("{}Token", "a".repeat(195));
        assert_eq!(
            scrub(&format!("{name}: value123")),
            format!("{name}: <redacted>")
        );
        assert_eq!(
            scrub("password:          hunter2"),
            "password:          <redacted>"
        );
        assert_eq!(
            scrub("password          = hunter2"),
            "password          = <redacted>"
        );
        assert_eq!(scrub("Bearer      tok.abc"), "Bearer <redacted>");
    }

    #[test]
    fn scrubs_a_secret_or_an_email_across_the_cut() {
        let pad = |before: usize| "a ".repeat((MAX_TEXT - before) / 2);
        let key = scrub(&format!("{}sk-abcdefghijklmnopqrstu rest", pad(8)));
        assert!(key.contains("<key>") && !key.contains("sk-ab"), "{key}");
        let email = scrub(&format!("{}ion.pop@example.ro rest", pad(6)));
        assert!(!email.contains("ion"), "{}", &email[MAX_TEXT - 20..]);
        assert!(email.ends_with(TRUNCATED));
    }

    #[test]
    fn scrubs_worst_case_texts_fast_and_cuts_long_ones() {
        let cases = [
            "a".repeat(100_000),
            "a-".repeat(50_000) + ":",
            "token-".repeat(16_667) + " ",
            "x-api-key".repeat(11_112) + "\"  ",
            format!("C:{}x", "\\".repeat(100_000)),
            "a@".repeat(50_000),
            "a.".repeat(50_000) + "@",
            "ș".repeat(50_000),
        ];
        let known = Known::default();
        scrub_text("warm up", &known);
        for text in cases {
            let start = std::time::Instant::now();
            let scrubbed = scrub_text(&text, &known);
            let took = start.elapsed();
            let head: String = scrubbed.chars().take(20).collect();
            assert!(took.as_millis() < 100, "{took:?} for {head}…");
            assert!(scrubbed.ends_with(TRUNCATED));
            assert!(scrubbed.len() <= MAX_TEXT + TRUNCATED.len());
        }
    }

    #[test]
    fn keeps_what_is_not_secret() {
        assert_eq!(
            scrub("church-hub@0.1.108 core::option::unwrap"),
            "church-hub@0.1.108 core::option::unwrap"
        );
    }

    #[test]
    fn scrubs_every_string_and_keeps_the_rest() {
        let scrubbed = scrub_value(
            json!({ "message": "/home/ion/x", "list": ["ws://pc.local"], "code": 1, "ip": null }),
            &Known::default(),
        );
        assert_eq!(
            scrubbed,
            json!({ "message": "~/x", "list": ["<address>"], "code": 1, "ip": null })
        );
    }
}
