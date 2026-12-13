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
/// Short words that name a secret only as a whole part of a name (`dbPass`, `x-auth`, `sid`), not inside one (`keyboard`).
const SECRET_WORDS: [&str; 6] = ["pass", "auth", "sid", "session", "jwt", "key"];

/// A name's parts: `userPass` → user, pass; `x-auth_key` → x, auth, key.
fn name_parts(name: &str) -> Vec<String> {
    let mut parts = vec![String::new()];
    let mut previous = ' ';
    for c in name.chars() {
        let new_word = !c.is_ascii_alphanumeric()
            || (c.is_ascii_uppercase()
                && (previous.is_ascii_lowercase() || previous.is_ascii_digit()));
        if new_word && !parts.last().is_some_and(String::is_empty) {
            parts.push(String::new());
        }
        if c.is_ascii_alphanumeric() {
            parts.last_mut().unwrap().push(c.to_ascii_lowercase());
        }
        previous = c;
    }
    parts
}

fn is_secret_name(name: &str) -> bool {
    SECRET_KEY.is_match(name)
        || name_parts(name)
            .iter()
            .any(|part| SECRET_WORDS.contains(&part.as_str()))
}

/// A join link's own parameters (`t`, `g`, `c`): secret when their value looks like a token.
fn is_link_param(name: &str) -> bool {
    matches!(name, "t" | "g" | "c")
}
static TOKEN_VALUE: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[A-Za-z0-9_-]{12,}$").unwrap());
static LINK_TOKEN: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[A-Za-z0-9_-]{12,}").unwrap());

/// A value that is a secret by its name alone: `password`, `userPass`, a link's `t` holding a token.
fn holds_secret(name: &str, value: &str) -> bool {
    is_secret_name(name) || (is_link_param(name) && TOKEN_VALUE.is_match(value))
}

/// One scrub step over a text.
type Rule = Box<dyn Fn(&str) -> String + Send + Sync>;

fn replace(pattern: &str, replacement: &'static str) -> Rule {
    let regex = Regex::new(pattern).unwrap();
    Box::new(move |text| regex.replace_all(text, replacement).into_owned())
}

static RULES: LazyLock<Vec<Rule>> = LazyLock::new(|| {
    vec![
        Box::new(decode_percents),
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
        // A bare query string or fragment opening the text: `t=…&g=…`, `token=…&x=…`
        Box::new(redact_opening_query),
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

static PERCENT_ENCODED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("(?:%[0-9A-Fa-f]{2})+").unwrap());

/// Where the rules end a value: decoded, these would cut it short and let its rest through.
fn ends_a_value(c: char) -> bool {
    c.is_whitespace() || "&#\"'<>,;".contains(c)
}

/// One run of `%XX` decoded, except what ends a value (`%26`, `%23`, `%20`, …),
/// which stays escaped; None when its bytes are not UTF-8.
fn decode_run(run: &str) -> Option<String> {
    let bytes = run
        .as_bytes()
        .chunks(3)
        .map(|chunk| u8::from_str_radix(std::str::from_utf8(&chunk[1..]).ok()?, 16).ok())
        .collect::<Option<Vec<u8>>>()?;
    let decoded = String::from_utf8(bytes).ok()?;
    Some(decoded.chars().fold(String::new(), |mut kept, c| {
        if ends_a_value(c) {
            let mut utf8 = [0; 4];
            for byte in c.encode_utf8(&mut utf8).bytes() {
                kept.push_str(&format!("%{byte:02X}"));
            }
        } else {
            kept.push(c);
        }
        kept
    }))
}

/// Percent-encoded text decoded (twice encoded too), so the rules see
/// `password=…` and encoded links, with every value ending where it did:
/// `?token=abc%26def` stays one value.
fn decode_percents(text: &str) -> String {
    let mut decoded = text.to_string();
    for _ in 0..3 {
        let next = PERCENT_ENCODED
            .replace_all(&decoded, |found: &Captures| {
                decode_run(&found[0]).unwrap_or_else(|| found[0].to_string())
            })
            .into_owned();
        if next == decoded {
            break;
        }
        decoded = next;
    }
    decoded
}

static OPENING_QUERY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^([\w.-]+=)[^&#\s"'<>]*(&?)"#).unwrap());

/// A text that opens with a query string (`name=value&…`) or a link's own `t=`, `g=`, `c=`.
fn redact_opening_query(text: &str) -> String {
    match OPENING_QUERY.captures(text) {
        Some(found) if !found[2].is_empty() || is_link_param(found[1].trim_end_matches('=')) => {
            let value_end = found.get(0).map_or(0, |all| all.end()) - found[2].len();
            format!("{}<redacted>{}", &found[1], &text[value_end..])
        }
        _ => text.to_string(),
    }
}

/// A name and what joins it to its value (`:`, `=`, quotes, escaped JSON's `\"`); group 1 opens a quoted value.
static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new("[A-Za-z0-9_-]+").unwrap());
static AFTER_NAME: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^\\?["']?\s*[:=]\s*(\\?["']?)"#).unwrap());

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
/// settings print them, whatever the name's length and spacing: one pass
/// over the names, each tested whole (is_secret_name). A link's `t`, `g`,
/// `c` count when a token follows (`"t":"…"`), read by its own characters
/// only, so the scan stays linear.
fn redact_secret_values(text: &str) -> String {
    let mut scrubbed = String::with_capacity(text.len());
    let (mut copied, mut at) = (0, 0);
    while let Some(found) = NAME.find_at(text, at) {
        at = found.end();
        let name = found.as_str();
        let secret = is_secret_name(name);
        if !secret && !is_link_param(name) {
            continue;
        }
        let Some(joint) = AFTER_NAME.captures(&text[at..]) else {
            continue;
        };
        let start = at + joint[0].len();
        let rest = &text[start..];
        let len = if secret {
            value_len(rest, &joint[1], name)
        } else {
            LINK_TOKEN.find(rest).map_or(0, |token| token.end())
        };
        if len == 0 {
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

/// A run of 20 or more id or base64 characters: a token, a hash, a key, a secret path.
static LONG_RUN: LazyLock<Regex> = LazyLock::new(|| Regex::new("[A-Za-z0-9+/=_-]{20,}").unwrap());
/// A run with a lowercase word between slashes is a path (`/churches/<id>/snapshots`): its parts are judged one by one.
static PATH_WORD: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("(?:^|/)[a-z]{3,}(?:/|$)").unwrap());
/// A built file's name (`WebSocketContext-B9xk2Lq1.js`): code, not a secret.
static CODE_FILE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"^\.(?:m?js|cjs|css|map|wasm|tsx?)\b").unwrap());

/// Random-looking: letters with digits, or 22+ letters in both cases.
fn looks_random(run: &str) -> bool {
    let has = |test: fn(&u8) -> bool| run.bytes().any(|b| test(&b));
    run.len() >= 20
        && ((has(u8::is_ascii_digit) && has(u8::is_ascii_alphabetic))
            || (run.len() >= 22 && has(u8::is_ascii_lowercase) && has(u8::is_ascii_uppercase)))
}

fn redact_run(run: &str) -> String {
    let hide = |part: &str| {
        if looks_random(part) {
            "<redacted>"
        } else {
            part
        }
        .to_string()
    };
    if run.contains('/') && PATH_WORD.is_match(run) {
        run.split('/').map(hide).collect::<Vec<_>>().join("/")
    } else {
        hide(run)
    }
}

/// Random-looking runs, in addresses and text alike (`/churches/<id>-<secret>/`, base64 keys).
fn redact_random_runs(text: &str) -> String {
    LONG_RUN
        .replace_all(text, |found: &Captures| {
            let after = &text[found.get(0).map_or(0, |m| m.end())..];
            if CODE_FILE.is_match(after) {
                found[0].to_string()
            } else {
                redact_run(&found[0])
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
                    Value::String(text) if holds_secret(&key, &text) => "<redacted>".into(),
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
        let stack_line = "at WebSocketContext-B9xk2Lq1Zz8aaa9bbbb.js:12:3 in useAnalyticsConsent";
        assert_eq!(scrub(stack_line), stack_line);
    }

    #[test]
    fn decodes_percent_encoded_text_before_scrubbing() {
        assert_eq!(scrub("sent password%3Dhunter2"), "sent password=<redacted>");
        assert_eq!(
            scrub("twice password%253Dhunter2"),
            "twice password=<redacted>"
        );
        assert_eq!(
            scrub("open https%3A%2F%2Frelay.example%2Flisten%2Fh1abcdefgh"),
            "open <address>/listen/<redacted>"
        );
        assert_eq!(
            scrub("100%25 done, bad %E2%82 kept"),
            "100% done, bad %E2%82 kept"
        );
    }

    #[test]
    fn keeps_every_value_whole_when_decoding() {
        assert_eq!(scrub("?token=abc%26def"), "?token=<redacted>");
        assert_eq!(scrub("password%3Dab%23cd"), "password=<redacted>");
        assert_eq!(
            scrub("open https%3A%2F%2Frelay.example%2Flisten%2Fh1abc%26defgh"),
            "open <address>/listen/<redacted>"
        );
        assert_eq!(scrub("?token=abc%C2%A0def"), "?token=<redacted>");
        assert_eq!(
            scrub("?s=a%20b%22c%27d%3Ce%3Ef%2Cg%3Bh%0Ai%0Dj"),
            "?s=<redacted>"
        );
    }

    #[test]
    fn redacts_a_join_links_bare_query_and_token_keys() {
        assert_eq!(
            scrub("t=tokabc123def456&g=grp987654321zz"),
            "t=<redacted>&g=<redacted>"
        );
        assert_eq!(scrub("g=grp987654321zz"), "g=<redacted>");
        assert_eq!(
            scrub(r#"{"t":"AbCdEfGh12345678","g":"short","c":"x"}"#),
            r#"{"t":"<redacted>","g":"short","c":"x"}"#
        );
        assert_eq!(
            scrub_value(
                json!({ "c": "AbCdEfGh12345678", "t": "x" }),
                &Known::default()
            ),
            json!({ "c": "<redacted>", "t": "x" })
        );
        assert_eq!(scrub("count=5 items"), "count=5 items");
        assert_eq!(scrub("set t=5 now"), "set t=5 now");
    }

    #[test]
    fn redacts_a_standard_base64_key_as_one_run() {
        assert_eq!(
            scrub("key MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAu1SU1L+7/abc== end"),
            "key <redacted> end"
        );
    }

    #[test]
    fn short_secret_words_count_as_whole_parts_of_a_name_only() {
        assert_eq!(
            scrub("db_pass=a1 userPass: a2 x-auth: a3 sid=a4 jwt: a5 apiKey=a6 sessionId=a7"),
            "db_pass=<redacted> userPass: <redacted> x-auth: <redacted> sid=<redacted> jwt: <redacted> apiKey=<redacted> sessionId=<redacted>"
        );
        let ordinary = "keyboard: qwerty compass=north bypass=yes monkey=1";
        assert_eq!(scrub(ordinary), ordinary);
        assert_eq!(
            scrub_value(
                json!({ "userPass": "a", "session": "b", "keyboard": "c" }),
                &Known::default()
            ),
            json!({ "userPass": "<redacted>", "session": "<redacted>", "keyboard": "c" })
        );
    }

    #[test]
    fn letter_only_runs_of_22_in_both_cases_are_tokens() {
        assert_eq!(scrub("id ABcdEFghIJklMNopQRstUV end"), "id <redacted> end");
        let ordinary = "id abcdefghijklmnopqrstuvwxyz ABcdEFghIJklMNopQRstU";
        assert_eq!(scrub(ordinary), ordinary);
    }

    #[test]
    fn redacts_after_any_name_length_and_any_spaces() {
        let name = format!("{}token", "a".repeat(195));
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
            "t:\"".repeat(33_334),
            format!("\"t\":\"{}", "a".repeat(100_000)),
            "%41".repeat(33_334),
            "%E2%82".repeat(16_667),
            "aB3+/".repeat(20_000),
            "abc/".repeat(25_000),
            "aB".repeat(50_000),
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
