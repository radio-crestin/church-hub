//! Reading the room configs' JSON the way the Python read its dicts: `float(x)`, `x or default`, truthiness.

use serde_json::Value;

/// A JSON number (or numeric string, as Python's float() accepts).
pub fn number(v: &Value) -> Option<f64> {
    match v {
        Value::Number(n) => n.as_f64(),
        Value::String(s) => s.trim().parse().ok(),
        Value::Bool(b) => Some(f64::from(u8::from(*b))),
        _ => None,
    }
}

/// `float(obj.get(key) or default)`: missing, null and 0 give the default.
pub fn number_or(obj: &Value, key: &str, default: f64) -> f64 {
    obj.get(key).filter(|v| truthy(v)).and_then(number).unwrap_or(default)
}

/// `obj.get(key)` as a number, None when missing or null.
pub fn opt_number(obj: &Value, key: &str) -> Option<f64> {
    obj.get(key).and_then(number)
}

/// `obj.get(key)` as a string.
pub fn str_of<'a>(obj: &'a Value, key: &str) -> Option<&'a str> {
    obj.get(key).and_then(Value::as_str)
}

/// `obj.get(key)` when it is truthy.
pub fn truthy_field<'a>(obj: &'a Value, key: &str) -> Option<&'a Value> {
    obj.get(key).filter(|v| truthy(v))
}

/// Python truthiness of a JSON value (None, empty dict/list/string, 0 and false are falsy).
pub fn truthy(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(a) => !a.is_empty(),
        Value::Object(o) => !o.is_empty(),
    }
}

/// A JSON array as a slice (empty when missing or not an array).
pub fn list<'a>(obj: &'a Value, key: &str) -> &'a [Value] {
    obj.get(key).and_then(Value::as_array).map_or(&[], Vec::as_slice)
}
