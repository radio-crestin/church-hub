use std::time::Duration;
#[cfg(target_os = "linux")]
use tauri::webview::{PermissionKind, PermissionResponse};
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder},
    Manager, WebviewUrl,
};
use tauri_plugin_opener::OpenerExt;
use tauri_utils::config::BackgroundThrottlingPolicy;
use tokio::time::sleep;

use crate::bring_forward::bring_forward;
use crate::page_area::{page_area_in_window, PageArea};
use crate::page_title::emit_page_title;

// Modern Chrome user agents for compatibility with sites like YouTube and WhatsApp Web
// Uses OS-specific user agent strings to match the actual platform
#[cfg(target_os = "macos")]
pub const CHROME_USER_AGENT: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

#[cfg(target_os = "windows")]
pub const CHROME_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

#[cfg(target_os = "linux")]
pub const CHROME_USER_AGENT: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

// Maximum retries for getting main window (handles timing issues during startup)
const MAX_MAIN_WINDOW_RETRIES: u32 = 10;
const RETRY_DELAY_MS: u64 = 200;

/// JavaScript fallback: intercept clicks and window.open, redirect external URLs
/// via location.href so the Rust on_navigation handler catches them.
/// This is a safety net for cases where on_new_window doesn't fire.
/// CSP-safe: no IPC calls, just location.href redirect.
const EXTERNAL_LINK_INTERCEPT_SCRIPT: &str = r#"
(function() {
    if (window.__churchHubLinkInterceptorInstalled) return;
    window.__churchHubLinkInterceptorInstalled = true;
    var pageOrigin = window.location.origin;
    console.log('[church-hub] Link interceptor installed for origin:', pageOrigin);

    document.addEventListener('click', function(e) {
        var el = e.target && e.target.closest ? e.target.closest('a[href]') : null;
        if (!el) return;
        var href = el.getAttribute('href');
        if (!href || href.startsWith('javascript:') || href.startsWith('#')) return;
        try {
            var url = new URL(href, window.location.href);
            if (url.origin !== pageOrigin) {
                console.log('[church-hub] External link click intercepted:', url.href);
                e.preventDefault();
                e.stopPropagation();
                e.stopImmediatePropagation();
                window.location.href = url.href;
            }
        } catch (_) {}
    }, true);

    var origOpen = window.open;
    window.open = function(url, target, features) {
        if (url) {
            try {
                var parsed = new URL(url, window.location.href);
                if (parsed.origin !== pageOrigin) {
                    console.log('[church-hub] External window.open intercepted:', parsed.href);
                    window.location.href = parsed.href;
                    return null;
                }
            } catch (_) {}
        }
        return origOpen.call(window, url, target, features);
    };
})();
"#;

/// Helper function to get the main window with retries. Looked up as a plain
/// window: once it holds a child webview it is no longer a "webview window"
/// (one webview), and `get_webview_window("main")` stops finding it, so a
/// second in-app page could not be created.
async fn get_main_window_with_retry(app: &tauri::AppHandle) -> Result<tauri::Window, String> {
    for attempt in 1..=MAX_MAIN_WINDOW_RETRIES {
        // List all available windows for debugging
        let windows = app.windows();
        let window_labels: Vec<_> = windows.keys().collect();
        println!(
            "[webview] Attempt {}/{}: Available windows: {:?}",
            attempt, MAX_MAIN_WINDOW_RETRIES, window_labels
        );

        if let Some(window) = app.get_window("main") {
            println!("[webview] Found main window on attempt {}", attempt);
            return Ok(window);
        }

        if attempt < MAX_MAIN_WINDOW_RETRIES {
            println!(
                "[webview] Main window not found, retry {}/{}...",
                attempt, MAX_MAIN_WINDOW_RETRIES
            );
            sleep(Duration::from_millis(RETRY_DELAY_MS)).await;
        }
    }

    // Final debug: list all windows
    let windows = app.windows();
    let window_labels: Vec<_> = windows.keys().collect();

    Err(format!(
        "Main window not found after {} retries. Available windows: {:?}",
        MAX_MAIN_WINDOW_RETRIES, window_labels
    ))
}

/// Moves a child webview over the page area its host measured.
fn place_over_page_area(
    webview: &tauri::Webview,
    host: &tauri::Webview,
    area: PageArea,
) -> Result<(), String> {
    let rect = page_area_in_window(host, area)?;
    #[cfg(target_os = "linux")]
    {
        crate::page_overlay::place_page(webview, rect)
            .map_err(|e| format!("Failed to place the page: {e}"))
    }
    #[cfg(not(target_os = "linux"))]
    {
        webview
            .set_position(rect.position())
            .map_err(|e| format!("Failed to set position: {}", e))?;
        webview
            .set_size(rect.size())
            .map_err(|e| format!("Failed to set size: {}", e))
    }
}

/// Shows a hidden child webview over the page area its host measured.
fn show_over_page_area(
    webview: &tauri::Webview,
    host: &tauri::Webview,
    area: PageArea,
) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    let shown = crate::page_overlay::show_page(webview, page_area_in_window(host, area)?);
    #[cfg(not(target_os = "linux"))]
    let shown = {
        place_over_page_area(webview, host, area)?;
        webview.show()
    };
    shown.map_err(|e| format!("Failed to show webview: {}", e))
}

/// Creates a child webview over the page area the calling webview (the app's
/// page) measured, in its own CSS pixels.
#[tauri::command]
pub async fn create_child_webview(
    app: tauri::AppHandle,
    host: tauri::Webview,
    label: String,
    url: String,
    area: PageArea,
) -> Result<(), String> {
    println!("[webview] Creating child webview '{}'", label);
    println!("[webview] URL: {}", url);

    // Get the main window with retry logic for timing issues
    let main_window = get_main_window_with_retry(&app).await?;

    // Check if webview already exists - if so, update position and show it
    if let Some(existing) = app.get_webview(&label) {
        println!("[webview] Webview '{}' already exists, updating position and showing it", label);
        return show_over_page_area(&existing, &host, area);
    }
    let rect = page_area_in_window(&host, area)?;

    // Create the webview URL
    let parsed_url: url::Url = url
        .parse()
        .map_err(|e| format!("Invalid URL '{}': {}", url, e))?;
    let webview_url = WebviewUrl::External(parsed_url.clone());

    // Extract origin for navigation filtering
    let origin = parsed_url.origin().unicode_serialization();
    let nav_origin_clone = origin.clone();
    let app_for_nav = app.clone();
    let app_for_new_window = app.clone();

    // Build and add the child webview with modern Chrome user agent
    // Note: We don't use auto_resize() because we want to control the exact position
    // A hidden page is throttled, not stopped (macOS 14+; Windows and Linux
    // slow a hidden webview on their own): its title, and so its sidebar
    // badge, still follows new messages, at a fraction of the CPU. Shown, it
    // runs at full speed whatever the policy.
    let webview_builder = WebviewBuilder::new(&label, webview_url)
        .user_agent(CHROME_USER_AGENT)
        .background_throttling(BackgroundThrottlingPolicy::Throttle)
        // Intercept direct navigation: open external URLs in system browser
        .on_navigation(move |nav_url| {
            let nav_origin = nav_url.origin().unicode_serialization();
            if nav_origin != nav_origin_clone {
                println!(
                    "[webview] External navigation intercepted: {} (origin: {} != {})",
                    nav_url, nav_origin, nav_origin_clone
                );
                if let Err(e) = app_for_nav.opener().open_url(nav_url.as_str(), None::<&str>) {
                    println!("[webview] Failed to open external URL: {}", e);
                }
                false // Block navigation in webview
            } else {
                true // Allow same-origin navigation
            }
        })
        // Intercept window.open / target="_blank": open external URLs in system browser
        .on_new_window(move |new_url, _features| {
            let new_origin = new_url.origin().unicode_serialization();
            if new_origin != origin {
                println!(
                    "[webview] New window request intercepted: {} (origin: {} != {})",
                    new_url, new_origin, origin
                );
                if let Err(e) = app_for_new_window.opener().open_url(new_url.as_str(), None::<&str>) {
                    println!("[webview] Failed to open external URL: {}", e);
                }
                NewWindowResponse::Deny // Don't open new window in app
            } else {
                NewWindowResponse::Allow // Allow same-origin popups
            }
        })
        // JS fallback: intercept clicks/window.open and redirect via location.href
        // This triggers on_navigation which opens external URLs in system browser
        .initialization_script(EXTERNAL_LINK_INTERCEPT_SCRIPT)
        .on_document_title_changed(move |webview, title| {
            emit_page_title(webview.app_handle(), webview.label(), title)
        });

    // The church chose this page, and it can't leave its own address: a call or
    // a voice message in it may use the microphone and the camera, as on a Mac.
    // Without an answer WebKitGTK refuses them; Windows asks by itself.
    #[cfg(target_os = "linux")]
    let webview_builder = webview_builder.on_permission_request(|_, kind| match kind {
        PermissionKind::Microphone | PermissionKind::Camera => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    });

    #[cfg(target_os = "linux")]
    crate::page_overlay::add_page(&main_window, webview_builder, rect).await?;
    #[cfg(not(target_os = "linux"))]
    #[cfg_attr(not(target_os = "macos"), allow(unused_variables))]
    let page = main_window
        .add_child(webview_builder, rect.position(), rect.size())
        .map_err(|e| format!("Failed to create child webview: {}", e))?;
    #[cfg(target_os = "macos")]
    crate::webcrypto_key::supply_webcrypto_master_key(&page);

    println!("[webview] Child webview '{}' created successfully with on_navigation + on_new_window + initialization_script handlers", label);

    Ok(())
}

/// Shows a child webview over the page area the calling webview measured
#[tauri::command]
pub async fn show_child_webview(
    app: tauri::AppHandle,
    host: tauri::Webview,
    label: String,
    area: PageArea,
) -> Result<(), String> {
    println!("[webview] Showing webview '{}'", label);

    let webview = app
        .get_webview(&label)
        .ok_or_else(|| format!("Webview '{}' not found", label))?;

    show_over_page_area(&webview, &host, area)?;

    println!("[webview] Webview '{}' shown", label);
    Ok(())
}

/// Hides a child webview (keeps it running in background)
#[tauri::command]
pub async fn hide_child_webview(app: tauri::AppHandle, label: String) -> Result<(), String> {
    println!("[webview] Hiding webview '{}'", label);

    if let Some(webview) = app.get_webview(&label) {
        webview
            .hide()
            .map_err(|e| format!("Failed to hide webview: {}", e))?;
        println!("[webview] Webview '{}' hidden", label);
    } else {
        println!("[webview] Webview '{}' not found (already closed?)", label);
    }

    Ok(())
}

/// Closes a child webview by label (destroys it)
#[tauri::command]
pub async fn close_child_webview(app: tauri::AppHandle, label: String) -> Result<(), String> {
    println!("[webview] Closing webview '{}'", label);

    if let Some(webview) = app.get_webview(&label) {
        webview
            .close()
            .map_err(|e| format!("Failed to close webview '{}': {}", label, e))?;
        println!("[webview] Webview '{}' closed", label);
    } else {
        println!("[webview] Webview '{}' not found (already closed?)", label);
    }

    Ok(())
}

/// Checks if a webview exists
#[tauri::command]
pub async fn webview_exists(app: tauri::AppHandle, label: String) -> Result<bool, String> {
    Ok(app.get_webview(&label).is_some())
}

/// Creates a native window with external URL and handlers for opening external links
/// in the system browser. Used for custom pages opened in native windows.
#[tauri::command]
pub async fn create_native_page_window(
    app: tauri::AppHandle,
    label: String,
    url: String,
    title: String,
    width: f64,
    height: f64,
    x: Option<f64>,
    y: Option<f64>,
    center: bool,
) -> Result<(), String> {
    println!("[webview] Creating native page window '{}' for URL: {}", label, url);

    // Check if window already exists
    if let Some(existing) = app.get_webview_window(&label) {
        println!("[webview] Window '{}' already exists, focusing", label);
        bring_forward(&existing.as_ref().window()).map_err(|e| format!("Failed to focus: {}", e))?;
        return Ok(());
    }

    let parsed_url: url::Url = url
        .parse()
        .map_err(|e| format!("Invalid URL '{}': {}", url, e))?;
    let origin = parsed_url.origin().unicode_serialization();
    let nav_origin_clone = origin.clone();
    let app_for_nav = app.clone();
    let app_for_new_window = app.clone();

    let mut builder = tauri::WebviewWindowBuilder::new(
        &app,
        &label,
        WebviewUrl::External(parsed_url),
    )
    .title(&title)
    .inner_size(width, height)
    .resizable(true)
    .maximizable(true)
    .minimizable(true)
    .decorations(true)
    .skip_taskbar(false)
    .focused(true)
    // The same browser as the page inside the app (and the same default data
    // store), so the site renders alike and one login serves both
    .user_agent(CHROME_USER_AGENT)
    .on_navigation(move |nav_url| {
        let nav_origin = nav_url.origin().unicode_serialization();
        if nav_origin != nav_origin_clone {
            println!(
                "[webview] Native window external navigation: {} (origin: {} != {})",
                nav_url, nav_origin, nav_origin_clone
            );
            if let Err(e) = app_for_nav.opener().open_url(nav_url.as_str(), None::<&str>) {
                println!("[webview] Failed to open external URL: {}", e);
            }
            false
        } else {
            true
        }
    })
    .on_new_window(move |new_url, _features| {
        let new_origin = new_url.origin().unicode_serialization();
        if new_origin != origin {
            println!(
                "[webview] Native window new window request: {} (origin: {} != {})",
                new_url, new_origin, origin
            );
            if let Err(e) = app_for_new_window.opener().open_url(new_url.as_str(), None::<&str>) {
                println!("[webview] Failed to open external URL: {}", e);
            }
            NewWindowResponse::Deny
        } else {
            NewWindowResponse::Allow
        }
    })
    .initialization_script(EXTERNAL_LINK_INTERCEPT_SCRIPT)
    .on_document_title_changed(move |window, title| {
        emit_page_title(window.app_handle(), window.label(), title)
    });

    if center {
        builder = builder.center();
    } else if let (Some(px), Some(py)) = (x, y) {
        builder = builder.position(px, py);
    }

    let window = builder
        .build()
        .map_err(|e| format!("Failed to create window: {}", e))?;
    #[cfg(target_os = "macos")]
    crate::webcrypto_key::supply_webcrypto_master_key(window.as_ref());

    // A closed window counts nothing any more: its page's badge goes.
    let app_for_close = app.clone();
    let label_for_close = label.clone();
    window.on_window_event(move |event| {
        if let tauri::WindowEvent::Destroyed = event {
            emit_page_title(&app_for_close, &label_for_close, String::new());
        }
    });

    println!("[webview] Native page window '{}' created with external link handlers", label);
    Ok(())
}

/// Moves a child webview over the page area the calling webview measured,
/// after the area moved or changed size
#[tauri::command]
pub async fn update_child_webview(
    app: tauri::AppHandle,
    host: tauri::Webview,
    label: String,
    area: PageArea,
) -> Result<(), String> {
    let webview = app
        .get_webview(&label)
        .ok_or_else(|| format!("Webview '{}' not found", label))?;
    place_over_page_area(&webview, &host, area)
}
