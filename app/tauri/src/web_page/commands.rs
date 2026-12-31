//! The commands of a projector window's own page (the app's), which decides by
//! what the screens show when the web page in that window is seen.

use super::{label, layers, place};
use crate::page_area::PageArea;
use tauri::{AppHandle, Manager, Webview};

/// Shows `page` over `area` of the calling projector window. False when it lies
/// in another window (or nowhere): the caller shows its live picture instead.
#[tauri::command]
pub async fn web_page_show(
    app: AppHandle,
    host: Webview,
    page: String,
    area: PageArea,
) -> Result<bool, String> {
    let Some(webview) = app.get_webview(&label(&page)) else {
        return Ok(false);
    };
    if webview.window().label() != host.window().label() {
        return Ok(false);
    }
    place::uncover(&webview, &page, &host, area)?;
    Ok(true)
}

/// Puts `page` back under the calling window's own page.
#[tauri::command]
pub async fn web_page_hide(app: AppHandle, host: Webview, page: String) -> Result<(), String> {
    match app.get_webview(&label(&page)) {
        Some(webview) if webview.window().label() == host.window().label() => {
            layers::cover(&webview)
        }
        _ => Ok(()),
    }
}
