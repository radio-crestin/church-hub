use super::rect::Rect;
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_window_state::AppHandleExt;

/// The bounds the window-state plugin saved for a window when the app last
/// quit, read from its state file: `None` on first launch.
pub fn remembered_bounds<R: Runtime>(app: &AppHandle<R>, label: &str) -> Option<Rect> {
    let state_file = app.path().app_config_dir().ok()?.join(app.filename());
    bounds_in_state_file(&std::fs::read_to_string(state_file).ok()?, label)
}

/// The plugin keeps a window's outer position and inner size; a window it
/// tracked but never measured is all zeros, which it treats as no state too.
fn bounds_in_state_file(json: &str, label: &str) -> Option<Rect> {
    let states: serde_json::Value = serde_json::from_str(json).ok()?;
    let window = states.get(label)?;
    let field = |name: &str| window.get(name).and_then(serde_json::Value::as_i64);
    let bounds = Rect {
        x: i32::try_from(field("x")?).ok()?,
        y: i32::try_from(field("y")?).ok()?,
        width: u32::try_from(field("width")?).ok()?,
        height: u32::try_from(field("height")?).ok()?,
    };
    (bounds.width > 0 && bounds.height > 0).then_some(bounds)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_saved_bounds_of_a_window() {
        let json = r#"{"main":{"width":2400,"height":1500,"x":-80,"y":60,"prev_x":0,"prev_y":0,
            "maximized":false,"visible":true,"decorated":true,"fullscreen":false}}"#;
        assert_eq!(
            bounds_in_state_file(json, "main"),
            Some(Rect::new(-80, 60, 2400, 1500))
        );
    }

    #[test]
    fn has_none_for_an_unknown_or_unmeasured_window() {
        let json = r#"{"main":{"width":0,"height":0,"x":0,"y":0}}"#;
        assert_eq!(bounds_in_state_file(json, "main"), None);
        assert_eq!(bounds_in_state_file(json, "song-1"), None);
    }
}
