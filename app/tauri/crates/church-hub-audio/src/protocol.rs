//! The wire format, one JSON object per line each way:
//! - request `{"id": 7, "action": "devices.list", "args": {...}}` (args optional);
//! - reply `{"id": 7, "result": ...}` or `{"id": 7, "error": {"code": "...", "message": "..."}}`;
//! - event `{"event": "devices.streamLost", ...}`, with no id.

use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Deserialize)]
pub struct Request {
    pub id: Value,
    pub action: String,
    #[serde(default)]
    pub args: Value,
}

#[derive(Debug, Serialize)]
pub struct Reply {
    pub id: Value,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<Failure>,
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Failure {
    pub code: &'static str,
    pub message: String,
}

impl Failure {
    /// The line wasn't a request.
    pub fn bad_request(message: impl Into<String>) -> Self {
        Self {
            code: "bad_request",
            message: message.into(),
        }
    }
    pub fn unknown_action(action: &str) -> Self {
        Self {
            code: "unknown_action",
            message: format!("No action {action}"),
        }
    }
    /// A deferred action gave no answer in time.
    pub fn timeout(message: impl Into<String>) -> Self {
        Self {
            code: "timeout",
            message: message.into(),
        }
    }
    /// The action ran and could not do it.
    pub fn failed(message: impl Into<String>) -> Self {
        Self {
            code: "failed",
            message: message.into(),
        }
    }
}

impl From<String> for Failure {
    fn from(message: String) -> Self {
        Failure::failed(message)
    }
}

impl Reply {
    pub fn of(id: Value, outcome: Result<Value, Failure>) -> Self {
        match outcome {
            Ok(result) => Reply {
                id,
                result: Some(result),
                error: None,
            },
            Err(error) => Reply {
                id,
                result: None,
                error: Some(error),
            },
        }
    }
}

/// An action's args as its own type; missing args read as `{}`.
pub fn args<T: for<'de> Deserialize<'de>>(args: Value) -> Result<T, Failure> {
    let args = if args.is_null() {
        Value::Object(Default::default())
    } else {
        args
    };
    serde_json::from_value(args).map_err(|e| Failure::bad_request(format!("Bad args: {e}")))
}
