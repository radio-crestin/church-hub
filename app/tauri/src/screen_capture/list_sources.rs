//! The screens and windows the operator can share, listed at once: their
//! thumbnails follow one by one (thumbnails/).

use super::source_id::SourceId;
use serde::Serialize;

/// Smaller windows are tool palettes, tray popups and the like.
const MIN_WINDOW_SIDE: u32 = 120;

#[derive(Debug, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct CaptureSource {
    #[serde(skip)]
    pub source: SourceId,
    pub id: String,
    pub kind: &'static str,
    pub name: String,
    pub app_name: Option<String>,
    pub width: u32,
    pub height: u32,
}

pub fn list_sources() -> Result<Vec<CaptureSource>, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("list screens: {e}"))?;
    let windows = xcap::Window::all().map_err(|e| format!("list windows: {e}"))?;
    let own_pid = std::process::id();
    Ok(monitors
        .iter()
        .filter_map(monitor_source)
        .chain(
            windows
                .iter()
                .filter(|w| is_shareable(w, own_pid))
                .filter_map(window_source),
        )
        .collect())
}

fn monitor_source(m: &xcap::Monitor) -> Option<CaptureSource> {
    let source = SourceId::Monitor(m.id().ok()?);
    Some(CaptureSource {
        source,
        id: source.to_string(),
        kind: "monitor",
        name: m
            .friendly_name()
            .ok()
            .filter(|n| !n.trim().is_empty())
            .or_else(|| m.name().ok())
            .unwrap_or_default(),
        app_name: None,
        width: m.width().unwrap_or(0),
        height: m.height().unwrap_or(0),
    })
}

fn window_source(w: &xcap::Window) -> Option<CaptureSource> {
    let source = SourceId::Window(w.id().ok()?);
    Some(CaptureSource {
        source,
        id: source.to_string(),
        kind: "window",
        name: w.title().unwrap_or_default(),
        app_name: w.app_name().ok().filter(|n| !n.is_empty()),
        width: w.width().unwrap_or(0),
        height: w.height().unwrap_or(0),
    })
}

/// A window worth offering: titled, visible, big enough, and not one of
/// Church Hub's own (sharing the projector window into itself loops).
fn is_shareable(w: &xcap::Window, own_pid: u32) -> bool {
    !w.title().unwrap_or_default().trim().is_empty()
        && !w.is_minimized().unwrap_or(true)
        && w.width().unwrap_or(0) >= MIN_WINDOW_SIDE
        && w.height().unwrap_or(0) >= MIN_WINDOW_SIDE
        && w.pid().map(|pid| pid != own_pid).unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Needs a desktop session: `cargo test -- --ignored` on a machine with a
    /// screen (CI runners have none).
    #[test]
    #[ignore]
    fn lists_this_machines_screens() {
        let sources = list_sources().unwrap();
        let screens: Vec<_> = sources.iter().filter(|s| s.kind == "monitor").collect();
        assert!(!screens.is_empty(), "no screen found");
        for screen in &screens {
            assert_eq!(screen.id.parse::<SourceId>(), Ok(screen.source));
            assert!(screen.width > 0 && screen.height > 0);
        }
    }
}
