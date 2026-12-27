//! What only a Linux desktop needs of the app: X11 for its windows, an entry
//! among the computer's apps, a start with the computer, the keys that work
//! from any program, its video plug-ins, and a clean environment for the
//! programs it starts.

pub mod autostart;
pub mod menu_entry;
pub mod outside_package;
mod prefer_x11;
pub mod system_keys;
pub mod video_plugins;

pub use prefer_x11::prefer_x11;

/// Whether the desktop is a Wayland one: there it guards the screen and the
/// keys, and an app asks it (its portals).
pub fn on_wayland() -> bool {
    std::env::var_os("WAYLAND_DISPLAY").is_some_and(|display| !display.is_empty())
}

/// A path as a program in a desktop entry's `Exec`, whatever it holds.
fn exec_path(path: &str) -> String {
    let mut quoted = String::from("\"");
    for c in path.chars() {
        match c {
            '"' | '`' | '$' => quoted.extend(['\\', c]),
            // A backslash is escaped for the quotes, then for the entry's file.
            '\\' => quoted.push_str(r"\\\\"),
            '%' => quoted.push_str("%%"),
            _ => quoted.push(c),
        }
    }
    quoted.push('"');
    quoted
}

#[cfg(test)]
mod tests {
    use super::exec_path;

    #[test]
    fn any_folder_can_hold_the_app() {
        assert_eq!(
            exec_path("/home/ana/Church Stuff/Church.Hub.AppImage"),
            r#""/home/ana/Church Stuff/Church.Hub.AppImage""#
        );
        assert_eq!(exec_path(r#"/a"b$c%d"#), r#""/a\"b\$c%%d""#);
    }
}
