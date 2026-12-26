use crate::domain::AppState;
use std::process::Command;
use std::time::{Duration, Instant};
use tauri::path::BaseDirectory;
use tauri::{AppHandle, Manager};
use tauri_plugin_shell::{process::CommandEvent, ShellExt};
use tokio::time::sleep;

/// Information about a process using a port
#[derive(Debug, Clone)]
pub struct PortProcessInfo {
    pub pid: u32,
    pub name: String,
}

/// Checks if a port is in use by attempting to bind to it
/// Returns true if the port is already in use (cannot bind)
pub fn is_port_in_use(port: u16) -> bool {
    use std::net::TcpListener;

    // Try to bind to the port - if it fails, the port is in use
    match TcpListener::bind(format!("127.0.0.1:{}", port)) {
        Ok(_listener) => {
            // Successfully bound, port is free
            // The listener will be dropped here, releasing the port
            false
        }
        Err(_) => {
            // Failed to bind, port is in use
            true
        }
    }
}

/// Gets information about the process using a specific port
/// Returns None if no process is using the port or if we can't determine the process
#[cfg(target_os = "macos")]
pub fn get_port_process_info(port: u16) -> Option<PortProcessInfo> {
    // Use lsof to find the process using the port
    let output = Command::new("lsof")
        .args(["-i", &format!(":{}", port), "-t"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let pid_str = String::from_utf8_lossy(&output.stdout);
    let pid: u32 = pid_str.trim().lines().next()?.parse().ok()?;

    // Get process name using ps
    let ps_output = Command::new("ps")
        .args(["-p", &pid.to_string(), "-o", "comm="])
        .output()
        .ok()?;

    let name = String::from_utf8_lossy(&ps_output.stdout)
        .trim()
        .to_string();

    Some(PortProcessInfo {
        pid,
        name: if name.is_empty() {
            "Unknown".to_string()
        } else {
            name
        },
    })
}

#[cfg(target_os = "windows")]
pub fn get_port_process_info(port: u16) -> Option<PortProcessInfo> {
    // Use netstat to find the PID
    let output = Command::new("netstat")
        .args(["-ano"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let output_str = String::from_utf8_lossy(&output.stdout);
    let port_str = format!(":{}", port);

    for line in output_str.lines() {
        if line.contains(&port_str) && line.contains("LISTENING") {
            let parts: Vec<&str> = line.split_whitespace().collect();
            if let Some(pid_str) = parts.last() {
                if let Ok(pid) = pid_str.parse::<u32>() {
                    // Get process name using tasklist
                    let tasklist_output = Command::new("tasklist")
                        .args(["/FI", &format!("PID eq {}", pid), "/FO", "CSV", "/NH"])
                        .output()
                        .ok()?;

                    let tasklist_str = String::from_utf8_lossy(&tasklist_output.stdout);
                    let trimmed = tasklist_str.trim();

                    // tasklist returns "INFO: No tasks are running..." for ghost PIDs
                    if trimmed.starts_with("INFO:") || trimmed.is_empty() {
                        return Some(PortProcessInfo {
                            pid,
                            name: String::new(), // Empty name signals ghost PID
                        });
                    }

                    let name = trimmed
                        .split(',')
                        .next()
                        .map(|s| s.trim_matches('"').to_string())
                        .unwrap_or_else(|| "Unknown".to_string());

                    return Some(PortProcessInfo { pid, name });
                }
            }
        }
    }
    None
}

#[cfg(target_os = "linux")]
pub fn get_port_process_info(port: u16) -> Option<PortProcessInfo> {
    // Use ss or lsof to find the process
    let output = Command::new("lsof")
        .args(["-i", &format!(":{}", port), "-t"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let pid_str = String::from_utf8_lossy(&output.stdout);
    let pid: u32 = pid_str.trim().lines().next()?.parse().ok()?;

    // Get process name from /proc
    let name = std::fs::read_to_string(format!("/proc/{}/comm", pid))
        .map(|s| s.trim().to_string())
        .unwrap_or_else(|_| "Unknown".to_string());

    Some(PortProcessInfo { pid, name })
}

/// Kills the process using a specific port
#[cfg(target_os = "macos")]
pub fn kill_port_process(port: u16) -> Result<(), String> {
    let output = Command::new("lsof")
        .args(["-i", &format!(":{}", port), "-t"])
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        return Err("No process found on port".to_string());
    }

    let pid_str = String::from_utf8_lossy(&output.stdout);
    for pid in pid_str.trim().lines() {
        println!("[port-conflict] Killing process with PID: {}", pid);
        let kill_result = Command::new("kill")
            .args(["-9", pid])
            .output()
            .map_err(|e| e.to_string())?;

        if !kill_result.status.success() {
            return Err(format!("Failed to kill process {}", pid));
        }
    }
    Ok(())
}

#[cfg(target_os = "windows")]
pub fn kill_port_process(port: u16) -> Result<(), String> {
    // Collect ALL PIDs connected to this port (listeners, CLOSE_WAIT, FIN_WAIT, etc.)
    let output = Command::new("netstat")
        .args(["-ano"])
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        return Err("Failed to run netstat".to_string());
    }

    let output_str = String::from_utf8_lossy(&output.stdout);
    let port_str = format!(":{}", port);
    let mut pids = std::collections::HashSet::new();

    for line in output_str.lines() {
        if line.contains(&port_str) {
            if let Some(pid_str) = line.split_whitespace().last() {
                if let Ok(pid) = pid_str.parse::<u32>() {
                    if pid != 0 {
                        pids.insert(pid);
                    }
                }
            }
        }
    }

    if pids.is_empty() {
        return Err("No process found on port".to_string());
    }

    let mut killed_any = false;
    for pid in &pids {
        // Check if process actually exists
        let tasklist_output = Command::new("tasklist")
            .args(["/FI", &format!("PID eq {}", pid), "/FO", "CSV", "/NH"])
            .output();

        let is_alive = match &tasklist_output {
            Ok(out) => {
                let s = String::from_utf8_lossy(&out.stdout);
                let trimmed = s.trim();
                !trimmed.is_empty() && !trimmed.starts_with("INFO:")
            }
            Err(_) => false,
        };

        if !is_alive {
            continue;
        }

        println!("[port-conflict] Killing PID {} on port {}", pid, port);
        match Command::new("taskkill")
            .args(["/F", "/PID", &pid.to_string()])
            .output()
        {
            Ok(result) if result.status.success() => {
                killed_any = true;
            }
            _ => {}
        }
    }

    if !killed_any && !pids.is_empty() {
        println!(
            "[port-conflict] Ghost PIDs on port {} — waiting for OS to release",
            port
        );
    }

    Ok(())
}

#[cfg(target_os = "linux")]
pub fn kill_port_process(port: u16) -> Result<(), String> {
    let output = Command::new("lsof")
        .args(["-i", &format!(":{}", port), "-t"])
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        return Err("No process found on port".to_string());
    }

    let pid_str = String::from_utf8_lossy(&output.stdout);
    for pid in pid_str.trim().lines() {
        println!("[port-conflict] Killing process with PID: {}", pid);
        let kill_result = Command::new("kill")
            .args(["-9", pid])
            .output()
            .map_err(|e| e.to_string())?;

        if !kill_result.status.success() {
            return Err(format!("Failed to kill process {}", pid));
        }
    }
    Ok(())
}

/// Automatically cleans up a port by killing the owning process (if any) and
/// waiting for the OS to release the binding. Returns Ok if the port is free,
/// Err if cleanup failed after all retries.
pub fn auto_cleanup_port(port: u16) -> Result<(), String> {
    const MAX_RETRIES: u32 = 6;
    const RETRY_DELAY_MS: u64 = 500;

    for attempt in 1..=MAX_RETRIES {
        if !is_port_in_use(port) {
            println!("[port-cleanup] Port {} is free", port);
            return Ok(());
        }

        println!(
            "[port-cleanup] Port {} in use, attempt {}/{}",
            port, attempt, MAX_RETRIES
        );

        match kill_port_process(port) {
            Ok(_) => println!("[port-cleanup] Kill command succeeded for port {}", port),
            Err(e) => println!("[port-cleanup] Kill attempt: {}", e),
        }

        // Wait for OS to release the port
        std::thread::sleep(std::time::Duration::from_millis(RETRY_DELAY_MS));
    }

    // Final check
    if is_port_in_use(port) {
        Err(format!(
            "Port {} is still in use after {} attempts. Please restart your computer or manually free the port.",
            port, MAX_RETRIES
        ))
    } else {
        Ok(())
    }
}

/// Waits for the server to be ready by polling the /ping endpoint (async version)
pub async fn wait_for_server_ready_async(port: u16, timeout_secs: u64) -> Result<(), String> {
    let start = Instant::now();
    let timeout = Duration::from_secs(timeout_secs);
    let url = format!("http://127.0.0.1:{}/ping", port);

    println!("[sidecar] Waiting for server to be ready on port {port}...");

    while start.elapsed() < timeout {
        // Use tokio::task::spawn_blocking for the HTTP request to avoid blocking async runtime
        let url_clone = url.clone();
        let result = tokio::task::spawn_blocking(move || {
            ureq::get(&url_clone)
                .timeout(Duration::from_millis(500))
                .call()
        })
        .await;

        match result {
            Ok(Ok(response)) if response.status() == 200 => {
                println!(
                    "[sidecar] Server is ready! (took {:.2}s)",
                    start.elapsed().as_secs_f64()
                );
                return Ok(());
            }
            _ => {
                sleep(Duration::from_millis(100)).await;
            }
        }
    }

    Err(format!(
        "Server failed to become ready within {} seconds",
        timeout_secs
    ))
}

/// The sidecar's last startup line (apps/server/src/index.ts).
const SERVER_READY: &str = "[startup] === Server Ready";

/// Mirrors the sidecar's stdout into the Tauri log while it starts: its
/// startup steps (`[startup] …`, `[boot] …`, `[migrations:info] …`) reach no
/// file otherwise, so a slow or stuck start leaves a trace. It stops at
/// [`SERVER_READY`]: from then on stdout is info chatter (OBS reconnects
/// every few seconds, one line per synced song), while warnings and errors
/// still reach the log through stderr. One per sidecar process.
struct StartupLog {
    done: bool,
}

impl StartupLog {
    fn new() -> Self {
        Self { done: false }
    }

    /// The line to write to the Tauri log, if any.
    fn entry(&mut self, line: &str) -> Option<String> {
        if self.done || !is_worth_logging(line) {
            return None;
        }
        self.done = line.starts_with(SERVER_READY);
        Some(format!("[sidecar-stdout] {line}"))
    }
}

/// Skipped: blank lines, and the sidecar's file logger's own lines (`[2026-…]
/// [LEVEL] …`, apps/server/src/utils/fileLogger.ts), already in server-*.log.
/// Debug/verbose lines of its `createLogger` print only when its DEBUG or
/// VERBOSE env asks for them.
fn is_worth_logging(line: &str) -> bool {
    !line.is_empty() && !is_file_logger_line(line)
}

/// `[2026-12-06T10:00:00.000Z] [INFO] [websocket] …`: starts with `[` and a year.
fn is_file_logger_line(line: &str) -> bool {
    let bytes = line.as_bytes();
    bytes.len() > 6
        && bytes[0] == b'['
        && bytes[1..5].iter().all(u8::is_ascii_digit)
        && bytes[5] == b'-'
}

pub fn start_server(app_handle: &AppHandle, server_port: u16) -> Result<(), String> {
    println!("[sidecar] Starting server...");
    if let Some(app_state) = app_handle.try_state::<AppState>() {
        if app_state.server.lock().is_some() {
            println!("[sidecar] Server is already running.");
            return Ok(());
        }
    }

    let t = Instant::now();
    let shell = app_handle.shell();
    let mut sidecar = shell
        .sidecar("church-hub-sidecar")
        .map_err(|err| err.to_string())?;
    println!("[startup] sidecar_create: {:?}", t.elapsed());

    let t = Instant::now();
    sidecar = sidecar.env("TZ", "UTC");
    sidecar = sidecar.env("NODE_ENV", "production");
    sidecar = sidecar.env("TAURI_MODE", "true");
    sidecar = sidecar.env("PORT", server_port.to_string());
    // The sidecar exits once this process is gone, however it ends: its stdin
    // pipe closes (apps/server/src/utils/exitWithParent.ts).
    sidecar = sidecar.env("CHURCH_HUB_EXIT_WITH_PARENT", "true");
    // A local review build's own data folder (see review.rs).
    if let Some(dir) = crate::review::data_dir() {
        sidecar = sidecar.env("CHURCH_HUB_DATA_DIR", dir);
    }

    // Pass PostHog config through to the sidecar so the server reports
    // to the same project as the Tauri shell and client.
    sidecar = sidecar.env("VITE_PUBLIC_POSTHOG_PROJECT_TOKEN", crate::posthog::project_token());
    sidecar = sidecar.env("VITE_PUBLIC_POSTHOG_HOST", crate::posthog::host());

    // Pass app version for database versioned backups
    let app_version = app_handle.config().version.clone().unwrap_or_default();
    sidecar = sidecar.env("APP_VERSION", &app_version);

    // Pass the client dist path for static file serving
    if let Ok(resource_dir) = app_handle.path().resolve("client-dist", BaseDirectory::Resource) {
        let resource_path = resource_dir.to_string_lossy().to_string();
        println!("[sidecar] Client dist path: {}", resource_path);
        sidecar = sidecar.env("CLIENT_DIST_PATH", resource_path);
    }

    // Where this bundle keeps its resources (MIDI module, backgrounds): Tauri
    // knows each OS's and installer's layout, e.g. /usr/lib/Church Hub on a
    // Linux .deb, which the sidecar can't guess.
    if let Ok(resource_dir) = app_handle.path().resource_dir() {
        sidecar = sidecar.env("CHURCH_HUB_RESOURCES_DIR", resource_dir.to_string_lossy().to_string());
    }
    println!("[startup] sidecar_env_setup: {:?}", t.elapsed());

    let t = Instant::now();
    let (mut rx, child) = sidecar.spawn().map_err(|err| err.to_string())?;
    println!("[startup] sidecar_process_spawn: {:?}", t.elapsed());

    let shutting_down = if let Some(app_state) = app_handle.try_state::<AppState>() {
        // A new sidecar is starting — clear any stale shutdown flag left by a
        // restart so its eventual exit isn't misread as an intentional stop.
        app_state
            .shutting_down
            .store(false, std::sync::atomic::Ordering::SeqCst);
        app_state
            .server_exited
            .store(false, std::sync::atomic::Ordering::SeqCst);
        let mut server_lock = app_state.server.lock();
        *server_lock = Some(child);
        Some(app_state.shutting_down.clone())
    } else {
        None
    };

    let app_handle_clone = app_handle.clone();

    tauri::async_runtime::spawn(async move {
        let mut startup_log = StartupLog::new();
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(data) => {
                    if let Ok(text) = String::from_utf8(data) {
                        let line = text.trim();
                        println!("[sidecar] stdout: {line}");
                        if let Some(entry) = startup_log.entry(line) {
                            crate::logging::log_line("INFO", &entry);
                        }
                    }
                }
                CommandEvent::Stderr(data) => {
                    if let Ok(text) = String::from_utf8(data) {
                        let line = text.trim();
                        eprintln!("[sidecar] stderr: {line}");
                        // Mirror sidecar stderr into the Tauri log so a crash
                        // BEFORE the sidecar's own logger is ready is still
                        // captured on disk for post-mortem.
                        crate::logging::log_line(
                            "ERROR",
                            &format!("[sidecar-stderr] {line}"),
                        );
                    }
                }
                CommandEvent::Error(err) => {
                    crate::report::error(
                        "sidecar-process",
                        &format!("Sidecar process error: {err}"),
                    );
                }
                CommandEvent::Terminated(payload) => {
                    println!("[sidecar] Server terminated: {payload:?}");

                    // Clear server reference
                    if let Some(app_state) = app_handle_clone.try_state::<AppState>() {
                        let mut server_lock = app_state.server.lock();
                        *server_lock = None;
                        app_state
                            .server_exited
                            .store(true, std::sync::atomic::Ordering::SeqCst);
                    }

                    let intentional = shutting_down
                        .as_ref()
                        .map(|f| f.load(std::sync::atomic::Ordering::SeqCst))
                        .unwrap_or(false);
                    if intentional {
                        crate::logging::log_line(
                            "INFO",
                            &format!("[sidecar] terminated (intentional): {payload:?}"),
                        );
                    } else {
                        // Unexpected sidecar death — the whole desktop app
                        // depends on it, so this is a hard error.
                        crate::report::error(
                            "sidecar-terminated",
                            &format!(
                                "Sidecar process exited unexpectedly (code {:?}, signal {:?})",
                                payload.code, payload.signal
                            ),
                        );
                    }
                }
                _ => {}
            }
        }
    });
    Ok(())
}

/// Kills what the sidecar started (a running stream's FFmpeg) along with it:
/// the sidecar's hard kill would leave it streaming, holding its port and,
/// on Windows, its .exe locked against an update. Windows ends the whole
/// tree, the sidecar included; macOS and Linux end its child processes.
fn kill_sidecar_children(sidecar_pid: u32) {
    let pid = sidecar_pid.to_string();
    #[cfg(windows)]
    let result = {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        Command::new("taskkill")
            .args(["/F", "/T", "/PID", &pid])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
    };
    #[cfg(unix)]
    let result = Command::new("pkill").args(["-KILL", "-P", &pid]).output();
    if let Err(err) = result {
        crate::logging::log_line(
            "WARN",
            &format!("[sidecar] could not stop its child processes: {err}"),
        );
    }
}

/// How long a stop waits for the sidecar to shut down by itself: a relay or
/// camera stream it runs ends properly (FFmpeg closes its files, the YouTube
/// broadcast ends) within 10 s; nothing else takes long.
const SIDECAR_EXIT_WAIT: Duration = Duration::from_secs(15);

/// Whether the sidecar exited within `limit`.
fn wait_for_exit(exited: &std::sync::atomic::AtomicBool, limit: Duration) -> bool {
    let deadline = Instant::now() + limit;
    while Instant::now() < deadline {
        if exited.load(std::sync::atomic::Ordering::SeqCst) {
            return true;
        }
        std::thread::sleep(Duration::from_millis(50));
    }
    exited.load(std::sync::atomic::Ordering::SeqCst)
}

/// Why the sidecar is stopped, as the line it is told (exitWithParent.ts):
/// closed by the operator, it forgets the slide on the screens; otherwise the
/// next start offers to put it back.
#[derive(Clone, Copy)]
pub enum StopReason {
    Closed,
    /// An update or a restart, of the server or of the computer.
    ComingBack,
}

impl StopReason {
    /// Why the app exits. Windows restarting (an update of its own, say)
    /// closes the app too, and nobody chose that in the middle of a service.
    pub fn of_exit() -> Self {
        #[cfg(windows)]
        {
            use windows::Win32::UI::WindowsAndMessaging::{GetSystemMetrics, SM_SHUTTINGDOWN};
            // SAFETY: reads one system value; it takes no pointer.
            if unsafe { GetSystemMetrics(SM_SHUTTINGDOWN) } != 0 {
                return Self::ComingBack;
            }
        }
        Self::Closed
    }

    fn line(self) -> &'static str {
        match self {
            Self::Closed => "SIDECAR SHUTDOWN\n",
            Self::ComingBack => "SIDECAR RESTART\n",
        }
    }
}

pub fn shutdown_server(app_handle: &AppHandle, reason: StopReason) -> Result<(), String> {
    println!("[sidecar] Shutting down server...");
    if let Some(app_state) = app_handle.try_state::<AppState>() {
        // Flag the deliberate stop BEFORE the kill so the process-event loop
        // logs the resulting Terminated as intentional, not an unexpected crash.
        app_state
            .shutting_down
            .store(true, std::sync::atomic::Ordering::SeqCst);
        // Taken out of the lock: the process-event loop takes it on exit.
        let server = app_state.server.lock().take();
        let Some(mut server) = server else {
            println!("[sidecar] Server is not running. Shutdown not needed.");
            return Ok(());
        };
        server.write(reason.line().as_bytes()).ok();
        if wait_for_exit(&app_state.server_exited, SIDECAR_EXIT_WAIT) {
            println!("[sidecar] Server shut down by itself.");
            return Ok(());
        }
        kill_sidecar_children(server.pid());
        if let Err(err) = server.kill() {
            let msg = format!("Failed to terminate sidecar: {err}");
            println!("[sidecar] {msg}");
            crate::report::error("sidecar-shutdown", &msg);
            return Err(err.to_string());
        }
        println!("[sidecar] Server terminated successfully.");
    }
    Ok(())
}

/// Restarts the sidecar server (async version - preferred)
pub async fn restart_server_async(app_handle: &AppHandle) -> Result<(), String> {
    println!("[sidecar] Restarting server...");

    // Get the server port from app state
    let server_port = if let Some(app_state) = app_handle.try_state::<AppState>() {
        app_state.server_port
    } else {
        3000 // fallback
    };

    // Shutdown the server
    shutdown_server(app_handle, StopReason::ComingBack)?;

    // Wait a bit for cleanup using async sleep (doesn't block main thread)
    sleep(Duration::from_millis(500)).await;

    // Start the server again
    start_server(app_handle, server_port)?;

    // Wait for server to be ready using async version
    wait_for_server_ready_async(server_port, 30).await?;

    println!("[sidecar] Server restarted successfully.");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::StartupLog;

    #[test]
    fn logs_startup_steps_and_migrations() {
        let mut log = StartupLog::new();
        for line in [
            "[startup] migrations: 812.4ms",
            "[migrations:info] Applying migration: 0042_songs",
            "[boot] phase=migrating elapsed=40ms",
        ] {
            assert_eq!(log.entry(line), Some(format!("[sidecar-stdout] {line}")));
        }
    }

    #[test]
    fn skips_blank_lines_and_file_logger_lines() {
        let mut log = StartupLog::new();
        assert_eq!(log.entry(""), None);
        let file_logger = "[2026-12-06T10:00:00.000Z] [DEBUG] [websocket] client connected";
        assert_eq!(log.entry(file_logger), None);
    }

    #[test]
    fn stops_after_the_server_is_ready() {
        let mut log = StartupLog::new();
        let ready = "[startup] === Server Ready (total: 3094.3ms) ===";
        assert!(log.entry(ready).is_some());
        assert_eq!(log.entry("[songs:info] Song updated: 488"), None);
        assert_eq!(log.entry("[INFO] [obs] Creating WebSocket connection..."), None);
    }
}
