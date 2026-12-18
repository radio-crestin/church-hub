//! Python semantics the port depends on: float formatting (repr(x)), truthiness of JSON values, float() of a
//! JSON value, os.path.abspath and str.splitlines. Fixed-point ("{:.2f}") needs nothing special: Rust's "{:.2}" rounds
//! the exact binary value half-to-even like Python.

use serde_json::Value;

/// Python truthiness of a JSON value: null, false, 0, "", [] and {} are false.
pub fn truthy(value: Option<&Value>) -> bool {
    value.is_some_and(crate::value::truthy)
}

/// os.path.abspath: joined to the working directory and normalised ("." and ".." removed lexically).
pub fn abspath(path: &str) -> String {
    let joined = std::path::Path::new(path);
    let absolute = if joined.is_absolute() { joined.to_path_buf() } else { std::env::current_dir().unwrap_or_default().join(joined) };
    let mut parts: Vec<std::path::Component> = vec![];
    for component in absolute.components() {
        match component {
            std::path::Component::CurDir => {}
            std::path::Component::ParentDir => {
                if matches!(parts.last(), Some(std::path::Component::Normal(_))) {
                    parts.pop();
                }
            }
            other => parts.push(other),
        }
    }
    parts.iter().collect::<std::path::PathBuf>().to_string_lossy().into_owned()
}

/// str.splitlines(): lines split at any line boundary Python knows, without the breaks.
pub fn splitlines(text: &str) -> Vec<&str> {
    let mut lines = vec![];
    let mut start = 0;
    let mut chars = text.char_indices().peekable();
    while let Some((i, c)) = chars.next() {
        let boundary = matches!(c, '\n' | '\r' | '\x0b' | '\x0c' | '\x1c' | '\x1d' | '\x1e' | '\u{85}' | '\u{2028}' | '\u{2029}');
        if boundary {
            lines.push(&text[start..i]);
            let mut end = i + c.len_utf8();
            if c == '\r' && chars.peek().is_some_and(|(_, n)| *n == '\n') {
                chars.next();
                end += 1;
            }
            start = end;
        }
    }
    if start < text.len() {
        lines.push(&text[start..]);
    }
    lines
}

/// float(value) for a JSON number or numeric string.
pub fn float(value: Option<&Value>) -> Option<f64> {
    match value? {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(if *b { 1.0 } else { 0.0 }),
        _ => None,
    }
}

/// Decimal digits and exponent of x in scientific form with `precision` digits after the point
/// (None: the shortest that round-trips), e.g. 1234.5 -> ("12345", 3).
fn scientific(x: f64, precision: Option<usize>) -> (String, i32) {
    let text = match precision {
        Some(p) => format!("{:.*e}", p, x.abs()),
        None => format!("{:e}", x.abs()),
    };
    let (mantissa, exponent) = text.split_once('e').expect("scientific notation");
    (mantissa.replace('.', ""), exponent.parse().expect("exponent"))
}

fn sign(x: f64) -> &'static str {
    if x.is_sign_negative() { "-" } else { "" }
}

fn special(x: f64) -> Option<String> {
    if x.is_nan() {
        Some("nan".into())
    } else if x.is_infinite() {
        Some(if x > 0.0 { "inf" } else { "-inf" }.into())
    } else {
        None
    }
}

/// Digits placed around the decimal point (exponent: position of the first digit), trailing zeros kept.
fn positional(digits: &str, exponent: i32) -> String {
    if exponent < 0 {
        format!("0.{}{}", "0".repeat((-exponent - 1) as usize), digits)
    } else {
        let point = exponent as usize + 1;
        if digits.len() <= point {
            format!("{}{}", digits, "0".repeat(point - digits.len()))
        } else {
            format!("{}.{}", &digits[..point], &digits[point..])
        }
    }
}

fn exponent_suffix(exponent: i32) -> String {
    format!("e{}{:02}", if exponent < 0 { '-' } else { '+' }, exponent.abs())
}

/// repr(x) / str(x) of a Python float: shortest round-trip digits, "2.0" for whole numbers, scientific
/// below 1e-4 and from 1e16.
pub fn repr(x: f64) -> String {
    if let Some(s) = special(x) {
        return s;
    }
    if x == 0.0 {
        return format!("{}0.0", sign(x));
    }
    let (digits, exponent) = scientific(x, None);
    let body = if (-4..16).contains(&exponent) {
        let text = positional(&digits, exponent);
        if text.contains('.') { text } else { format!("{text}.0") }
    } else {
        let mantissa = if digits.len() > 1 { format!("{}.{}", &digits[..1], &digits[1..]) } else { digits.clone() };
        format!("{}{}", mantissa, exponent_suffix(exponent))
    };
    format!("{}{}", sign(x), body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn repr_matches_python() {
        let cases = [(-1.378, "-1.378"), (2.0, "2.0"), (1e16, "1e+16"), (1e-5, "1e-05"), (0.0001, "0.0001"), (123.456, "123.456"), (1.5e300, "1.5e+300")];
        for (x, expected) in cases {
            assert_eq!(repr(x), expected, "{x}");
        }
    }
}
