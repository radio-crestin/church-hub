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
        replace(
            &format!(
                r#"([?#&{}{}][\w.-]+=)[^&#\s"'<>]*"#,
                stand_in_of('&'),
                stand_in_of('#')
            ),
            "${1}<redacted>",
        ),
        replace(
            &format!(r"(?i)\b(Bearer|Basic)({}+)[\w.~+/=-]+", *SPACE),
            "${1}${2}<redacted>",
        ),
        Box::new(redact_secret_values),
        replace(
            r"\b(?:sk|pk|rk)-[\w-]{16,}|\bAIza[\w-]{35}|\bgh[pousr]_[A-Za-z0-9]{36,}|\bxox[abprs]-[\w-]{10,}|\bAKIA[0-9A-Z]{16}\b",
            "<key>",
        ),
        replace(
            &format!(r#"\b(?:https?|wss?)://[^\s/"'?#{}]+"#, *STAND_INS),
            "<address>",
        ),
        replace(
            &format!(
                r#"[^\s@"'<>(),;:{}]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{{2,}}\b"#,
                *STAND_INS
            ),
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

// Percent-encoded text, decoded for the scrub so its rules see `password=…`
// and encoded links. A decoded character that ends a value (a space, `&`,
// `#`, a quote, …) becomes a private-use stand-in: part of a value, as its
// escape was, so `?token=abc%26def` stays one value; neither `\w` nor `\s`,
// so `\b` still works around it; and the rules that start or end at such a
// character take its stand-in too. restore_escapes puts the escapes back. A
// text that already holds one of these private-use characters gets an escape
// in its place. The same as percentEscapes.ts.

/// Every character `\s` matches, in Rust's rules or the TypeScript ones.
const SPACES: &str = "\t\n\u{b}\u{c}\r \u{85}\u{a0}\u{1680}\u{2000}\u{2001}\u{2002}\u{2003}\u{2004}\u{2005}\u{2006}\u{2007}\u{2008}\u{2009}\u{200a}\u{2028}\u{2029}\u{202f}\u{205f}\u{3000}\u{feff}";
const MARKS: &str = "&#\"'<>,;";
const FIRST_STAND_IN: u32 = 0xE000;

fn value_ends() -> impl Iterator<Item = char> {
    SPACES.chars().chain(MARKS.chars())
}

/// The private-use stand-in of a character that ends a value; None for any other.
fn stand_in(c: char) -> Option<char> {
    value_ends()
        .position(|end| end == c)
        .and_then(|index| char::from_u32(FIRST_STAND_IN + index as u32))
}

fn in_class(code: u32) -> String {
    format!(r"\x{{{code:X}}}")
}

/// A value end's stand-in, as a regex writes it.
fn stand_in_of(c: char) -> String {
    in_class(stand_in(c).expect("a value end") as u32)
}

/// For a regex character class: the stand-ins of spaces, and of every value end.
static SPACE_STAND_INS: LazyLock<String> = LazyLock::new(|| {
    let last = FIRST_STAND_IN + SPACES.chars().count() as u32 - 1;
    format!("{}-{}", in_class(FIRST_STAND_IN), in_class(last))
});
static STAND_INS: LazyLock<String> = LazyLock::new(|| {
    let last = FIRST_STAND_IN + value_ends().count() as u32 - 1;
    format!("{}-{}", in_class(FIRST_STAND_IN), in_class(last))
});
/// Spaces, and decoded ones.
static SPACE: LazyLock<String> = LazyLock::new(|| format!(r"[\s{}]", *SPACE_STAND_INS));

static PERCENT_ENCODED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("(?:%[0-9A-Fa-f]{2})+").unwrap());
static STAND_IN: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(&format!("[{}]", *STAND_INS)).unwrap());

/// One run of `%XX` decoded, what ends a value as its stand-in; None when its bytes are not UTF-8.
fn decode_run(run: &str) -> Option<String> {
    let bytes = run
        .as_bytes()
        .chunks(3)
        .map(|chunk| u8::from_str_radix(std::str::from_utf8(&chunk[1..]).ok()?, 16).ok())
        .collect::<Option<Vec<u8>>>()?;
    let decoded = String::from_utf8(bytes).ok()?;
    Some(decoded.chars().map(|c| stand_in(c).unwrap_or(c)).collect())
}

/// Decoded, twice-encoded text too; what ends a value as its stand-in.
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

/// A character as percent escapes: `&` → `%26`.
fn escaped(c: char) -> String {
    let mut utf8 = [0; 4];
    c.encode_utf8(&mut utf8)
        .bytes()
        .map(|byte| format!("%{byte:02X}"))
        .collect()
}

/// Every stand-in back to its escape: `%20`, `%26`, `%22`, …
fn restore_escapes(text: &str) -> String {
    STAND_IN
        .replace_all(text, |found: &Captures| {
            let code = found[0].chars().next().map_or(0, |c| c as u32);
            value_ends()
                .nth((code - FIRST_STAND_IN) as usize)
                .map(escaped)
                .unwrap_or_default()
        })
        .into_owned()
}

static OPENING_QUERY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^([\w.-]+=)([^&#\s"'<>]*)(&?)"#).unwrap());

/// A text that opens with a query string (`name=value&…`, a decoded `&` too) or a link's own `t=`, `g=`, `c=`.
fn redact_opening_query(text: &str) -> String {
    let decoded_amp = stand_in('&').expect("a value end");
    match OPENING_QUERY.captures(text) {
        Some(found)
            if !found[3].is_empty()
                || found[2].contains(decoded_amp)
                || is_link_param(found[1].trim_end_matches('=')) =>
        {
            let value_end = found.get(2).map_or(0, |value| value.end());
            format!("{}<redacted>{}", &found[1], &text[value_end..])
        }
        _ => text.to_string(),
    }
}

/// A name and what joins it to its value (`:`, `=`, quotes, escaped JSON's `\"`); group 1 opens a quoted value.
static NAME: LazyLock<Regex> = LazyLock::new(|| Regex::new("[A-Za-z0-9_-]+").unwrap());
static AFTER_NAME: LazyLock<Regex> = LazyLock::new(|| {
    let quotes = format!("{}{}", stand_in_of('"'), stand_in_of('\''));
    let space = &*SPACE;
    Regex::new(&format!(
        r#"^\\?["'{quotes}]?{space}*[:=]{space}*(\\?["'{quotes}]?)"#
    ))
    .unwrap()
});

static DOUBLE_QUOTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^(?:[^"\\\r\n]|\\.)*"#).unwrap());
static SINGLE_QUOTED: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"^(?:[^'\\\r\n]|\\.)*"#).unwrap());
/// A value between decoded quotes (`%22…%22`), to the closing one.
static DECODED_DOUBLE_QUOTED: LazyLock<Regex> = LazyLock::new(|| {
    let quote = stand_in_of('"');
    Regex::new(&format!(r"^(?:[^{quote}\\\r\n]|\\.)*")).unwrap()
});
static DECODED_SINGLE_QUOTED: LazyLock<Regex> = LazyLock::new(|| {
    let quote = stand_in_of('\'');
    Regex::new(&format!(r"^(?:[^{quote}\\\r\n]|\\.)*")).unwrap()
});
static ESCAPED_QUOTED: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[^\\\r\n]*").unwrap());
static TO_LINE_END: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[^\r\n]*").unwrap());
static WORD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r#"^[^\s"',;&]+"#).unwrap());

/// How long the value at the start of `rest` is: to its closing quote, the line's end, or the word's.
fn value_len(rest: &str, quote: &str, name: &str) -> usize {
    let value: &Regex = match quote {
        "\"" => &DOUBLE_QUOTED,
        "'" => &SINGLE_QUOTED,
        "\\\"" | "\\'" => &ESCAPED_QUOTED,
        _ if quote.chars().eq(stand_in('"')) => &DECODED_DOUBLE_QUOTED,
        _ if quote.chars().eq(stand_in('\'')) => &DECODED_SINGLE_QUOTED,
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
        decode_percents(head(text, WINDOW)),
        |scrubbed, (pattern, replacement)| {
            pattern.replace_all(&scrubbed, *replacement).into_owned()
        },
    );
    let scrubbed = restore_escapes(
        &RULES
            .iter()
            .fold(known_scrubbed, |scrubbed, rule| rule(&scrubbed)),
    );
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
#[path = "../../crates/hostfx/tests/support/thread_seconds.rs"]
mod thread_seconds;

#[cfg(test)]
mod tests {
    use super::thread_seconds::thread_seconds;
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
    fn decoded_value_ends_still_bound_the_rules() {
        assert_eq!(
            scrub("open%20https%3A%2F%2Fhost.example"),
            "open%20<address>"
        );
        assert_eq!(scrub("ip%2010.0.0.5"), "ip%20<ip>");
        assert_eq!(scrub("%20C:%5CUsers%5Cbob"), "%20~");
        assert_eq!(scrub("Bearer%20abc.def"), "Bearer%20<redacted>");
        assert_eq!(scrub("x%26s=secret"), "x%26s=<redacted>");
        assert_eq!(scrub("?token=abc%26def"), "?token=<redacted>");
        assert_eq!(
            scrub("%22password%22%3A%22x%22"),
            "%22password%22:%22<redacted>%22"
        );
        assert_eq!(
            scrub("%22password%22%3A%22a%5C%22b%22 end"),
            "%22password%22:%22<redacted>%22 end"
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
        assert_eq!(scrub("Bearer      tok.abc"), "Bearer      <redacted>");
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
            "%20".repeat(33_334),
            "%22password%22%3A%22".repeat(5_000),
            format!("Bearer{}", "%20".repeat(33_334)),
            "x%26s=".repeat(16_667),
            format!("%22password%22%3A%22{}", "a".repeat(100_000)),
        ];
        let known = Known::default();
        scrub_text("warm up", &known);
        for text in cases {
            let start = thread_seconds();
            let scrubbed = scrub_text(&text, &known);
            let took = thread_seconds() - start;
            let head: String = scrubbed.chars().take(20).collect();
            assert!(took < 0.1, "{took:.3} s for {head}…");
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
