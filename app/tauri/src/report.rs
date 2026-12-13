//! Unified error reporting for the Tauri shell.
//!
//! Mirrors the server's `reportError` helper: every recoverable error worth
//! recording goes to BOTH the on-disk log (`tauri-YYYY-MM-DD.log`) AND PostHog
//! (while the user shares usage data) in a single call, so a field failure is
//! never console-only. Panics already go through both via the panic hook;
//! this covers the non-panic paths (sidecar crash/exit, server-ready timeout,
//! port cleanup, shutdown).

use crate::logging;
use crate::posthog;

/// Report a recoverable error to BOTH the log file and PostHog.
pub fn error(context: &str, message: &str) {
    logging::log_line("ERROR", &format!("[{context}] {message}"));
    posthog::capture_exception(context, message);
}
