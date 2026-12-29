//! Where a child webview goes in the window: over the part of the app's page
//! it stands for. Open this when an embedded page sits in the wrong place.

use serde::Deserialize;
use tauri::{LogicalPosition, LogicalSize, Manager};

use crate::commands::ZoomState;

/// The part of the app's page a child webview stands for, as the page measured
/// it: its rect in CSS pixels of the page's viewport, and that viewport's size.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PageArea {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
    pub viewport_width: f64,
    pub viewport_height: f64,
}

/// A rect in the window's logical pixels, from the top-left of its content view.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct LogicalRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

impl LogicalRect {
    pub fn position(&self) -> LogicalPosition<f64> {
        LogicalPosition::new(self.x, self.y)
    }

    pub fn size(&self) -> LogicalSize<f64> {
        LogicalSize::new(self.width, self.height)
    }
}

/// Places a page area in the window. The host webview (the app's page) has its
/// own place in the window, and the page may not get all of it: on macOS Tauri
/// gives the window a full-size content view, so the host webview starts under
/// the title bar and WebKit shows the page below it. What the host is taller
/// than its zoomed viewport is that top inset (0 on Windows and Linux).
pub fn area_in_window(area: PageArea, host: LogicalRect, zoom: f64) -> LogicalRect {
    let top_inset = (host.height - area.viewport_height * zoom).max(0.0);
    LogicalRect {
        x: host.x + area.x * zoom,
        y: host.y + top_inset + area.y * zoom,
        width: area.width * zoom,
        height: area.height * zoom,
    }
}

/// The host webview's place in its window, in logical pixels.
pub fn host_rect<R: tauri::Runtime>(host: &tauri::Webview<R>) -> Result<LogicalRect, String> {
    let scale = host
        .window()
        .scale_factor()
        .map_err(|e| format!("Failed to read the scale factor: {e}"))?;
    let bounds = host
        .bounds()
        .map_err(|e| format!("Failed to read the webview bounds: {e}"))?;
    let position = bounds.position.to_logical::<f64>(scale);
    let size = bounds.size.to_logical::<f64>(scale);
    Ok(LogicalRect {
        x: position.x,
        y: position.y,
        width: size.width,
        height: size.height,
    })
}

/// The host webview's zoom, as the app's zoom commands set it (1 until zoomed).
fn host_zoom<R: tauri::Runtime>(host: &tauri::Webview<R>) -> f64 {
    host.try_state::<ZoomState>()
        .and_then(|state| state.zoom_levels.lock().get(host.label()).copied())
        .unwrap_or(1.0)
}

/// Where the page area the host measured is in the window.
pub fn page_area_in_window<R: tauri::Runtime>(
    host: &tauri::Webview<R>,
    area: PageArea,
) -> Result<LogicalRect, String> {
    let rect = area_in_window(area, host_rect(host)?, host_zoom(host));
    println!("[webview] page area {area:?} -> window {rect:?}");
    Ok(rect)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn area(x: f64, y: f64, width: f64, height: f64, viewport: (f64, f64)) -> PageArea {
        PageArea {
            x,
            y,
            width,
            height,
            viewport_width: viewport.0,
            viewport_height: viewport.1,
        }
    }

    fn rect(x: f64, y: f64, width: f64, height: f64) -> LogicalRect {
        LogicalRect {
            x,
            y,
            width,
            height,
        }
    }

    #[test]
    fn a_host_filling_the_window_places_the_area_where_the_page_has_it() {
        let placed = area_in_window(
            area(226.0, 0.0, 1310.0, 952.0, (1536.0, 952.0)),
            rect(0.0, 0.0, 1536.0, 952.0),
            1.0,
        );
        assert_eq!(placed, rect(226.0, 0.0, 1310.0, 952.0));
    }

    #[test]
    fn the_macos_title_bar_over_the_host_pushes_the_area_below_it() {
        // Full-size content view: the host spans the 32 px title bar too.
        let placed = area_in_window(
            area(226.0, 0.0, 1310.0, 952.0, (1536.0, 952.0)),
            rect(0.0, 0.0, 1536.0, 984.0),
            1.0,
        );
        assert_eq!(placed, rect(226.0, 32.0, 1310.0, 952.0));
    }

    #[test]
    fn a_zoomed_host_scales_the_area_into_window_pixels() {
        let placed = area_in_window(
            area(200.0, 10.0, 1080.0, 780.0, (1280.0, 800.0)),
            rect(0.0, 0.0, 1600.0, 1032.0),
            1.25,
        );
        assert_eq!(placed, rect(250.0, 44.5, 1350.0, 975.0));
    }

    #[test]
    fn a_host_placed_in_the_window_offsets_the_area() {
        let placed = area_in_window(
            area(10.0, 20.0, 100.0, 50.0, (400.0, 300.0)),
            rect(5.0, 7.0, 400.0, 300.0),
            1.0,
        );
        assert_eq!(placed, rect(15.0, 27.0, 100.0, 50.0));
    }

    #[test]
    fn a_viewport_taller_than_the_host_never_lifts_the_area() {
        let placed = area_in_window(
            area(0.0, 0.0, 100.0, 100.0, (400.0, 310.0)),
            rect(0.0, 0.0, 400.0, 300.0),
            1.0,
        );
        assert_eq!(placed.y, 0.0);
    }
}
