pub mod commands;
pub mod domain;
pub mod logging;
pub mod posthog;
pub mod report;
pub mod review;

// Desktop-only modules
#[cfg(desktop)]
pub mod audio;
#[cfg(target_os = "linux")]
mod linux_desktop;
#[cfg(desktop)]
mod main_window;
#[cfg(desktop)]
pub mod page_area;
#[cfg(target_os = "linux")]
mod page_overlay;
#[cfg(desktop)]
pub mod page_title;
#[cfg(target_os = "linux")]
mod port_listeners;
#[cfg(desktop)]
pub mod screen_capture;
#[cfg(desktop)]
mod file_dialogs;
#[cfg(desktop)]
pub mod server;
#[cfg(desktop)]
pub mod updater;
#[cfg(desktop)]
mod updater_plugin;
#[cfg(desktop)]
pub mod webview;
#[cfg(desktop)]
mod notifications;
#[cfg(target_os = "macos")]
mod webcrypto_key;
#[cfg(mobile)]
mod launch_link;

use commands::{clear_pending_import, get_pending_import, get_server_config};
#[cfg(desktop)]
use commands::PendingImport;
#[cfg(desktop)]
use commands::{reset_zoom, restart_server, toggle_devtools, zoom_in, zoom_out, ZoomState};
#[cfg(all(desktop, not(debug_assertions)))]
use server::auto_cleanup_port;
#[cfg(desktop)]
use webview::{
    close_child_webview, create_child_webview, create_native_page_window, hide_child_webview,
    show_child_webview, update_child_webview, webview_exists,
};
#[cfg(desktop)]
use domain::AppState;
#[cfg(desktop)]
use parking_lot::Mutex;
#[cfg(desktop)]
use std::path::PathBuf;
#[cfg(desktop)]
use std::sync::Arc;
use std::time::Instant;
#[cfg(desktop)]
use tauri::Emitter;
use tauri::RunEvent;
#[cfg(desktop)]
use tauri::Manager;
#[cfg(desktop)]
use tauri::WindowEvent;

/// Files the app opens when the OS hands them over: a PowerPoint to import,
/// an OpenSong song, a program, or a Church Hub song file (.chsongs).
#[cfg(desktop)]
fn is_opened_file(path: &std::path::Path) -> bool {
    path.extension().is_some_and(|ext| {
        ["pptx", "opensong", "churchprogram", "chsongs"]
            .iter()
            .any(|known| ext.eq_ignore_ascii_case(known))
    })
}
/// Whether the window-state plugin remembers and restores a window.
///
/// Projection windows place themselves: each screen records the monitor it
/// belongs on and whether it runs fullscreen, and the window is built at that
/// geometry before it is ever shown. Letting the plugin restore them as well
/// put them back wherever they happened to be last, which on a multi-monitor
/// desk lands the projection on the wrong display and shows the window moving
/// there. Sidebar page windows (`page-*`) are placed by the client, which
/// remembers their bounds and falls back to 80% of the work area, centred, when
/// those bounds are off every monitor; the plugin restoring them too overrode
/// that. Monitor badges are up for three seconds and have nothing worth
/// remembering.
#[cfg(desktop)]
fn window_state_restores(label: &str) -> bool {
    !["display-", "page-", "monitor-badge-"]
        .iter()
        .any(|prefix| label.starts_with(prefix))
}

/// What the window-state plugin remembers about a window.
#[cfg(desktop)]
fn window_state_flags() -> tauri_plugin_window_state::StateFlags {
    use tauri_plugin_window_state::StateFlags;
    StateFlags::POSITION
        | StateFlags::SIZE
        | StateFlags::MAXIMIZED
        | StateFlags::FULLSCREEN
        | StateFlags::DECORATIONS
        | StateFlags::VISIBLE
}

/// "Open Church Hub when the computer starts": a LaunchAgent on macOS, the
/// Run registry key on Windows, an XDG autostart entry on Linux. The entry
/// keeps the name church-hub (the product name up to v0.1.109; the plugin
/// defaults to the current one), so an install that switched it on before
/// the rename still reads it as on and can switch it off.
#[cfg(desktop)]
fn autostart_plugin<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    let builder = tauri_plugin_autostart::Builder::new().app_name("church-hub");
    #[cfg(target_os = "macos")]
    let builder = builder.macos_launcher(tauri_plugin_autostart::MacosLauncher::LaunchAgent);
    builder.build()
}

/// The LaunchAgent names the app's path, which a new install can change: a
/// DMG puts "Church Hub.app" beside a church-hub.app from before the rename,
/// which then goes to the Trash. While autostart is on, point it at the copy
/// that runs. Never from a dev or review build, which share the entry's name.
#[cfg(all(target_os = "macos", not(debug_assertions)))]
fn refresh_autostart_path<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    use tauri_plugin_autostart::ManagerExt;
    if crate::review::data_dir().is_some() {
        return;
    }
    let autolaunch = app.autolaunch();
    let refreshed = match autolaunch.is_enabled() {
        Ok(true) => autolaunch.enable(),
        other => other.map(|_| ()),
    };
    if let Err(err) = refreshed {
        let message = format!("[autostart] could not refresh its path: {err}");
        logging::log_line("WARN", &message);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    linux_desktop::prefer_x11();

    // File logging — initialize before anything else so we capture startup
    // events. Best-effort: a logging failure must never block the app.
    logging::init();
    logging::log_line("info", "=== Tauri Starting ===");

    let mut context = tauri::generate_context!();
    review::apply(&mut context);

    // PostHog, while the user shares anonymous usage data (posthog/mod.rs).
    posthog::start(&context.package_info().version.to_string());

    // Boot heartbeat — filter `app_started` + `component:"tauri"` in the
    // PostHog dashboard to confirm the Rust shell's capture path works.
    posthog::capture_event("app_started", serde_json::json!({}));

    // Panic hook: log to stderr (preserves existing console output) and ship
    // a blocking PostHog event so it flushes before the process aborts.
    let default_panic = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let msg = if let Some(s) = info.payload().downcast_ref::<&str>() {
            s.to_string()
        } else if let Some(s) = info.payload().downcast_ref::<String>() {
            s.clone()
        } else {
            "Unknown panic".to_string()
        };

        let location = info
            .location()
            .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
            .unwrap_or_else(|| "unknown".to_string());

        eprintln!("[PANIC] {} at {}", msg, location);
        logging::log_line("fatal", &format!("PANIC {} at {}", msg, location));

        posthog::capture_panic_blocking(&format!("{msg} at {location}"));

        default_panic(info);
    }));

    let app_start = Instant::now();
    println!("[startup] === Tauri Starting ===");

    // Enable GPU acceleration on Windows by ignoring the GPU blocklist
    // This ensures hardware-accelerated rendering for video playback (e.g., YouTube)
    #[cfg(target_os = "windows")]
    {
        let t = Instant::now();
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--ignore-gpu-blocklist --enable-gpu-rasterization --enable-accelerated-video-decode",
        );
        println!("[startup] gpu_config: {:?}", t.elapsed());
    }

    let builder_start = Instant::now();

    // Essential plugins only - minimal set for fast startup
    let t = Instant::now();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init());  // Needed for sidecar
    println!("[startup] plugin_shell: {:?}", t.elapsed());

    let t = Instant::now();
    let builder = builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_websocket::init())
        .plugin(tauri_plugin_keep_screen_on::init())
        .plugin(tauri_plugin_screen_brightness::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_os::init());
    println!("[startup] plugins_core: {:?}", t.elapsed());

    // The phone apps scan the computer's pairing QR code (Settings > Phones),
    // and open the hub's links in the app (src/features/app-links).
    #[cfg(mobile)]
    let builder = builder
        .plugin(tauri_plugin_barcode_scanner::init())
        .plugin(tauri_plugin_deep_link::init());

    // The app ends above Android's on-screen keyboard.
    #[cfg(target_os = "android")]
    let builder = builder.plugin(tauri_plugin_keyboard_inset::init());

    // Start the embedded audio player (rodio) with internal HTTP API
    #[cfg(desktop)]
    let music_port = {
        let t = std::time::Instant::now();
        let music_port = audio::start_audio_server(audio::AudioPlayer::new());
        println!("[startup] audio_server: {:?}", t.elapsed());
        music_port
    };

    // Global shortcut plugin is desktop-only
    #[cfg(desktop)]
    let builder = {
        let t = Instant::now();
        let b = builder.plugin(tauri_plugin_global_shortcut::Builder::new().build());
        println!("[startup] plugin_shortcut: {:?}", t.elapsed());
        b
    };

    // In-app updates (an Intel build under Rosetta asks for Apple Silicon's).
    #[cfg(desktop)]
    let builder = {
        let t = Instant::now();
        let b = builder.plugin(updater_plugin::updater_plugin());
        println!("[startup] plugin_updater: {:?}", t.elapsed());
        b
    };

    // "Open Church Hub when the computer starts", switched from Settings.
    #[cfg(desktop)]
    let builder = builder.plugin(autostart_plugin());

    // New messages as the system's notifications, on Windows and Linux; only
    // the main window may send them (capabilities/notifications-plugin.json).
    // macOS sends its own (src/notifications/).
    #[cfg(any(target_os = "windows", target_os = "linux"))]
    let builder = builder.plugin(tauri_plugin_notification::init());

    // Window state plugin is desktop-only
    #[cfg(desktop)]
    let builder = {
        let t = Instant::now();
        let b = builder.plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(window_state_flags())
                .with_filter(window_state_restores)
                // Restored by main_window::open_main_window, which sizes the
                // window before it first shows.
                .skip_initial_state(main_window::MAIN_WINDOW_LABEL)
                .build(),
        );
        println!("[startup] plugin_window_state: {:?}", t.elapsed());
        b
    };

    // Single-instance plugin - ensures only one instance runs, passes files to existing instance
    #[cfg(desktop)]
    let builder = {
        let t = Instant::now();
        let b = builder.plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            println!("[single-instance] Second instance launched with args: {args:?}");

            // Check if any argument is a file we handle
            for arg in args.iter().skip(1) {
                // Skip first arg (exe path)
                let path = PathBuf::from(arg);
                if is_opened_file(&path) {
                    println!("[single-instance] File detected: {path:?}");

                    // Emit event to frontend so it can import the file
                    if let Err(e) = app.emit("file-opened", path.to_string_lossy().to_string()) {
                        println!("[single-instance] Failed to emit file-opened: {e}");
                    }

                    // Focus the main window (a plain window lookup: with an
                    // in-app page open it holds two webviews)
                    if let Some(window) = app.get_window("main") {
                        // Unminimize if minimized
                        let _ = window.unminimize();
                        // Bring to front and focus
                        let _ = window.set_focus();
                    }

                    break; // Only handle first file
                }
            }
        }));
        println!("[startup] plugin_single_instance: {:?}", t.elapsed());
        b
    };

    // Window event handling is desktop-only (close child windows on main close)
    #[cfg(desktop)]
    let builder = builder.on_window_event(|window, event| {
        // When the main window is closed, close all display windows and exit
        if let WindowEvent::CloseRequested { .. } = event {
            if window.label() == "main" {
                println!("[window-event] Main window close requested");

                // Get all webview windows
                let app_handle = window.app_handle();
                let windows = app_handle.webview_windows();

                // Close all display windows and custom-page webviews
                let child_windows: Vec<_> = windows
                    .into_iter()
                    .filter(|(label, _)| {
                        label.starts_with("display-") || label.starts_with("custom-page-")
                    })
                    .collect();

                println!(
                    "[window-event] Closing {} child windows/webviews",
                    child_windows.len()
                );

                for (label, win) in child_windows {
                    println!("[window-event] Closing: {label}");
                    if let Err(e) = win.close() {
                        println!("[window-event] Failed to close {label}: {e}");
                    }
                }

                // Also close any child webviews
                let webviews = app_handle.webviews();
                let custom_webviews: Vec<_> = webviews
                    .into_iter()
                    .filter(|(label, _)| label.starts_with("custom-page-"))
                    .collect();

                for (label, wv) in custom_webviews {
                    println!("[window-event] Closing webview: {label}");
                    if let Err(e) = wv.close() {
                        println!("[window-event] Failed to close webview {label}: {e}");
                    }
                }

                // Exit the application immediately - Tauri handles cleanup gracefully
                // No need for blocking sleep which would freeze the main thread
                println!("[window-event] Exiting application");
                app_handle.exit(0);
            }
        }
    });

    // Desktop setup hook
    #[cfg(desktop)]
    let builder = builder.setup(move |app| {
        println!("[startup] tauri_builder: {:?}", builder_start.elapsed());
        let setup_start = Instant::now();

        let t = Instant::now();
        if let Err(err) = main_window::open_main_window(app.handle(), window_state_flags()) {
            println!("[window] Failed to open the main window: {err}");
            report::error("main-window-open", &err.to_string());
        }
        println!("[startup] main_window_open: {:?}", t.elapsed());

        #[cfg(all(target_os = "macos", not(debug_assertions)))]
        refresh_autostart_path(app.handle());

        // In dev the server runs on the port from `build.devUrl` (3001, so it
        // never takes the installed app's 3000; worktree configs override it,
        // e.g. 3002) — hardcoding a port here would make `get_server_config`
        // point the webview at the wrong server. In release the sidecar binds
        // 3000, unless this is a local review build with its own port
        // (review.rs, app/scripts/review-build.ts).
        #[cfg(debug_assertions)]
        let server_port: u16 = app
            .config()
            .build
            .dev_url
            .as_ref()
            .and_then(|url| url.port())
            .unwrap_or(3001);
        #[cfg(not(debug_assertions))]
        let server_port: u16 = review::server_port().unwrap_or(3000);

        let t = Instant::now();
        let app_state = AppState {
            server: Arc::new(Mutex::new(None)),
            server_port,
            music_port,
            shutting_down: Arc::new(std::sync::atomic::AtomicBool::new(false)),
            server_exited: Arc::new(std::sync::atomic::AtomicBool::new(false)),
        };
        app.manage(app_state);
        #[cfg(desktop)]
        file_dialogs::allow_from_app_server(app, server_port)?;

        // Did the previous run's update land? Answered from the marker it
        // left, before anything else can ask.
        updater::init(app);

        // Initialize zoom state for tracking zoom levels per webview
        let zoom_state = ZoomState {
            zoom_levels: Mutex::new(std::collections::HashMap::new()),
        };
        app.manage(zoom_state);
        #[cfg(desktop)]
        app.manage(screen_capture::ScreenCapture::default());
        #[cfg(not(target_os = "linux"))]
        app.manage(screen_capture::gpu::share_surface::ShareSurfaces::<tauri::Wry>::default());
        println!("[startup] setup_app_state: {:?}", t.elapsed());

        // Handle file association - check CLI args for PPTX file
        let t = Instant::now();
        let pending_import = PendingImport {
            file_path: Mutex::new(None),
        };

        let args: Vec<String> = std::env::args().collect();
        if args.len() > 1 {
            let path = PathBuf::from(&args[1]);
            if is_opened_file(&path) {
                println!("[file-association] File detected: {path:?}");
                *pending_import.file_path.lock() = Some(path);
            }
        }

        app.manage(pending_import);
        println!("[startup] setup_file_association: {:?}", t.elapsed());

        // In dev mode, the server is started by beforeDevCommand, so skip sidecar
        // In release mode, start the sidecar server
        #[cfg(not(debug_assertions))]
        {
            // Automatically clean up port if in use (kill stale processes, wait for ghost PIDs)
            let t = Instant::now();
            if let Err(e) = auto_cleanup_port(server_port) {
                println!("[port-conflict] Auto-cleanup failed: {}", e);
                report::error(
                    "port-cleanup",
                    &format!("port {} auto-cleanup failed: {}", server_port, e),
                );
                use tauri_plugin_dialog::DialogExt;
                app.dialog()
                    .message(format!(
                        "Could not free port {}:\n\n{}\n\nPlease manually close the application using this port and try again.",
                        server_port, e
                    ))
                    .title("Port Conflict")
                    .kind(tauri_plugin_dialog::MessageDialogKind::Error)
                    // Never blocking here: this is the thread that draws it.
                    .show(|_| std::process::exit(1));
                return Ok(());
            }
            println!("[startup] port_cleanup: {:?}", t.elapsed());

            // Start the sidecar server
            let t = Instant::now();
            if let Err(err) = server::start_server(app.handle(), server_port) {
                println!("[sidecar] Failed to start the server: {err}");
                report::error(
                    "sidecar-spawn",
                    &format!("sidecar spawn failed: {}", err),
                );
            }
            println!("[startup] sidecar_spawn: {:?}", t.elapsed());

            // Don't wait for the server here: setup blocks the event loop, so
            // the window would stay hidden for the whole first start (seconds
            // of database setup). The window shows at once; its loading page
            // follows the server's /health. The wait only logs and reports.
            tauri::async_runtime::spawn(async move {
                let t = Instant::now();
                match server::wait_for_server_ready_async(server_port, 30).await {
                    Ok(()) => logging::log_line("info", "sidecar server ready"),
                    Err(err) => {
                        println!("[sidecar] {err}");
                        report::error(
                            "server-ready-timeout",
                            &format!("server not ready: {}", err),
                        );
                    }
                }
                println!("[startup] server_ready_wait: {:?}", t.elapsed());
            });
        }

        #[cfg(debug_assertions)]
        println!("[dev] Skipping sidecar - using dev server from beforeDevCommand");

        // Inject keyboard shortcut handler into main webview
        let t = Instant::now();
        if app.webview_windows().get("main").is_some() {
            let keyboard_handler = r#"
                (function() {
                    if (window.__tauriKeyboardHandlerInstalled) return;
                    window.__tauriKeyboardHandlerInstalled = true;

                    document.addEventListener('keydown', async (e) => {
                        const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
                        const ctrlOrCmd = isMac ? e.metaKey : e.ctrlKey;

                        // F12 or Ctrl+Shift+I: Toggle DevTools
                        if (e.key === 'F12' || (ctrlOrCmd && e.shiftKey && e.key === 'I')) {
                            e.preventDefault();
                            try {
                                await window.__TAURI__.core.invoke('toggle_devtools');
                            } catch (err) {
                                console.error('Failed to toggle devtools:', err);
                            }
                            return;
                        }

                        // Ctrl/Cmd + Plus or Ctrl/Cmd + =: Zoom in
                        if (ctrlOrCmd && (e.key === '+' || e.key === '=')) {
                            e.preventDefault();
                            try {
                                await window.__TAURI__.core.invoke('zoom_in');
                            } catch (err) {
                                console.error('Failed to zoom in:', err);
                            }
                            return;
                        }

                        // Ctrl/Cmd + Minus: Zoom out
                        if (ctrlOrCmd && e.key === '-') {
                            e.preventDefault();
                            try {
                                await window.__TAURI__.core.invoke('zoom_out');
                            } catch (err) {
                                console.error('Failed to zoom out:', err);
                            }
                            return;
                        }

                        // Ctrl/Cmd + 0: Reset zoom
                        if (ctrlOrCmd && e.key === '0') {
                            e.preventDefault();
                            try {
                                await window.__TAURI__.core.invoke('reset_zoom');
                            } catch (err) {
                                console.error('Failed to reset zoom:', err);
                            }
                            return;
                        }

                        // Prevent function keys (F1-F11) from browser default actions (e.g., F5 refresh, F6 address bar)
                        // These may be configured as shortcuts and handled by Tauri global-shortcut plugin
                        if (/^F([1-9]|1[01])$/.test(e.key)) {
                            e.preventDefault();
                            return;
                        }
                    });

                    console.log('[tauri] Keyboard handler installed: F1-F11 (prevented browser default), F12/Ctrl+Shift+I (DevTools), Ctrl+/-/0 (Zoom)');
                })();
            "#;

            // We need to inject after page load, so we'll add a listener
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                // Small delay to ensure page is loaded
                std::thread::sleep(std::time::Duration::from_millis(500));
                if let Some(wv) = handle.webview_windows().get("main") {
                    if let Err(e) = wv.eval(keyboard_handler) {
                        println!("[keyboard] Failed to inject keyboard handler: {e}");
                    } else {
                        println!("[keyboard] Keyboard shortcuts installed");
                    }
                }
            });
        }
        println!("[startup] keyboard_handler_setup: {:?}", t.elapsed());

        println!("[startup] setup_hook_total: {:?}", setup_start.elapsed());
        println!("[startup] === Tauri Ready (total: {:?}) ===", app_start.elapsed());

        Ok(())
    });

    // Mobile setup hook (simplified - no sidecar, no file association)
    #[cfg(mobile)]
    let builder = builder.setup(move |_app| {
        println!("[startup] tauri_builder: {:?}", builder_start.elapsed());
        println!("[mobile] Mobile mode - server connection configured by user");
        println!("[startup] === Tauri Ready (total: {:?}) ===", app_start.elapsed());
        Ok(())
    });

    // Desktop: include all commands including webview management
    #[cfg(desktop)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_server_config,
        get_pending_import,
        clear_pending_import,
        create_child_webview,
        create_native_page_window,
        close_child_webview,
        show_child_webview,
        hide_child_webview,
        update_child_webview,
        webview_exists,
        toggle_devtools,
        zoom_in,
        zoom_out,
        reset_zoom,
        restart_server,
        updater::prepare_update_install,
        updater::abort_update_install,
        updater::take_update_outcome,
        screen_capture::commands::screen_capture_sources,
        screen_capture::commands::screen_capture_start,
        screen_capture::commands::screen_capture_stop,
        screen_capture::surface_commands::screen_share_surface_show,
        screen_capture::surface_commands::screen_share_surface_hide,
        file_dialogs::save_file::save_file_with_dialog,
        file_dialogs::save_folder::save_files_to_folder_with_dialog,
        file_dialogs::pick_path::pick_path_with_dialog,
        notifications::permission::notification_permission,
        notifications::permission::request_notification_permission,
        #[cfg(target_os = "macos")]
        notifications::show::show_notification
    ]);

    // Mobile: only basic commands (no webview management)
    #[cfg(mobile)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        get_server_config,
        get_pending_import,
        clear_pending_import,
        launch_link::launch_link
    ]);

    println!("[startup] builder_chain_setup: {:?}", builder_start.elapsed());
    let build_start = Instant::now();

    #[cfg(desktop)]
    main_window::start_main_window_hidden(&mut context);
    let app = builder
        .build(context)
        .expect("error while running tauri application");

    println!("[startup] tauri_build: {:?}", build_start.elapsed());

    #[cfg(target_os = "ios")]
    launch_link::keep_launch_link();
    app.run(|app_handle, event| {
        // Suppress unused variable warning (used conditionally per platform)
        let _ = &app_handle;
        match event {
            // Handle file association when app is already running (macOS Apple Events only)
            #[cfg(target_os = "macos")]
            RunEvent::Opened { urls } => {
                for url in urls {
                    if let Ok(path) = url.to_file_path() {
                        if is_opened_file(&path) {
                            println!("[file-association] Opened event: {path:?}");

                            // Emit event to frontend
                            if let Err(e) =
                                app_handle.emit("file-opened", path.to_string_lossy().to_string())
                            {
                                println!("[file-association] Failed to emit: {e}");
                            }
                        }
                    }
                }
            }
            RunEvent::ExitRequested { .. } | RunEvent::Exit => {
                // Only shutdown sidecar on desktop in release mode (we started it)
                #[cfg(all(desktop, not(debug_assertions)))]
                if let Err(e) = server::shutdown_server(app_handle, server::StopReason::of_exit()) {
                    println!("[sidecar] Failed to shut down server on exit: {e}");
                }
            }
            _ => {}
        }
    });
}

#[cfg(all(test, desktop))]
mod tests {
    use super::window_state_restores;

    #[test]
    fn window_state_restores_only_windows_nothing_else_places() {
        assert!(window_state_restores("main"));
        assert!(window_state_restores("song-42"));
        assert!(!window_state_restores("display-1"));
        assert!(!window_state_restores("page-custom_1767730144882_yd2xnu2"));
        assert!(!window_state_restores("monitor-badge-0"));
    }
}
