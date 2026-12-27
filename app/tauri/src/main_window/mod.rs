//! Where the main window opens: where the operator last left it, or, on first
//! launch (or when that spot is off every connected monitor), at 90% of the
//! work area, centred. The window starts hidden and is shown once placed, so
//! it never visibly jumps from its configured 1200×800 to its real size.

mod first_launch_bounds;
mod overlaps_a_monitor;
mod rect;
mod remembered_bounds;

use first_launch_bounds::first_launch_bounds;
use overlaps_a_monitor::overlaps_a_monitor;
use rect::Rect;
use remembered_bounds::remembered_bounds;
use tauri::{AppHandle, Manager, Monitor, PhysicalPosition, PhysicalSize, Runtime, WebviewWindow};
use tauri_plugin_window_state::{StateFlags, WindowExt};

pub const MAIN_WINDOW_LABEL: &str = "main";

/// Builds the main window hidden, so [`open_main_window`] can size it before
/// it first appears. Done here rather than with `"visible": false` in
/// tauri.conf.json, which the iOS and Android builds share and never show.
pub fn start_main_window_hidden<R: Runtime>(context: &mut tauri::Context<R>) {
    for window in &mut context.config_mut().app.windows {
        if window.label == MAIN_WINDOW_LABEL {
            window.visible = false;
        }
    }
}

/// Places the hidden main window and shows it, even when placing it failed.
/// The window-state plugin skips the main window's initial restore (it would
/// show the window at its configured size first), so its remembered bounds are
/// restored here.
pub fn open_main_window<R: Runtime>(
    app: &AppHandle<R>,
    state_flags: StateFlags,
) -> tauri::Result<()> {
    let Some(window) = app.get_webview_window(MAIN_WINDOW_LABEL) else {
        return Ok(());
    };
    #[cfg(target_os = "linux")]
    crate::page_overlay::hold_app_page(&window)?;
    let placed = place_main_window(app, &window, state_flags);
    window.show()?;
    window.set_focus()?;
    placed
}

fn place_main_window<R: Runtime>(
    app: &AppHandle<R>,
    window: &WebviewWindow<R>,
    state_flags: StateFlags,
) -> tauri::Result<()> {
    let monitors: Vec<Rect> = window
        .available_monitors()?
        .iter()
        .map(monitor_rect)
        .collect();
    let remembered = remembered_bounds(app, MAIN_WINDOW_LABEL)
        .filter(|bounds| overlaps_a_monitor(*bounds, &monitors));
    match remembered {
        Some(_) => window.restore_state(state_flags),
        None => fill_screen_share(window),
    }
}

fn fill_screen_share<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    let Some(monitor) = window.current_monitor()?.or(window.primary_monitor()?) else {
        return window.center();
    };
    let work_area = monitor.work_area();
    let bounds = first_launch_bounds(
        Rect::new(
            work_area.position.x,
            work_area.position.y,
            work_area.size.width,
            work_area.size.height,
        ),
        monitor.scale_factor(),
    );
    // The bounds are the whole window; set_size takes the content area, so
    // leave room for the title bar and borders.
    let (outer, inner) = (window.outer_size()?, window.inner_size()?);
    window.set_size(PhysicalSize::new(
        bounds
            .width
            .saturating_sub(outer.width.saturating_sub(inner.width)),
        bounds
            .height
            .saturating_sub(outer.height.saturating_sub(inner.height)),
    ))?;
    window.set_position(PhysicalPosition::new(bounds.x, bounds.y))
}

fn monitor_rect(monitor: &Monitor) -> Rect {
    let (position, size) = (monitor.position(), monitor.size());
    Rect::new(position.x, position.y, size.width, size.height)
}
