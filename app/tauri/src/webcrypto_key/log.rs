/// Writes a line to the console and to the day's Tauri log file.
pub fn log(level: &str, message: &str) {
    let line = format!("[webcrypto-key] {message}");
    println!("{line}");
    crate::logging::log_line(level, &line);
}
