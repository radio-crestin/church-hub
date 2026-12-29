//! A key as the desktop portal writes it: `CTRL+SHIFT+Right`, its modifiers in
//! capitals and the key by its X name.

use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

/// The app's spelling of a shortcut in the portal's; None for a key it has no
/// name for here, which the user then picks in the desktop's window.
pub fn trigger(shortcut: &str) -> Option<String> {
    let parsed: Shortcut = shortcut.parse().ok()?;
    let key = key_name(parsed.key)?;
    let modifiers = [
        (Modifiers::CONTROL, "CTRL+"),
        (Modifiers::ALT, "ALT+"),
        (Modifiers::SHIFT, "SHIFT+"),
        (Modifiers::SUPER, "LOGO+"),
    ];
    let held = modifiers
        .iter()
        .filter(|(modifier, _)| parsed.mods.contains(*modifier));
    Some(held.map(|(_, name)| *name).collect::<String>() + &key)
}

fn key_name(code: Code) -> Option<String> {
    let name = code.to_string();
    if let Some(letter) = name.strip_prefix("Key") {
        return Some(letter.to_lowercase());
    }
    if let Some(digit) = name.strip_prefix("Digit") {
        return Some(digit.into());
    }
    if name.starts_with('F') && name[1..].parse::<u8>().is_ok() {
        return Some(name);
    }
    let named = match code {
        Code::ArrowUp => "Up",
        Code::ArrowDown => "Down",
        Code::ArrowLeft => "Left",
        Code::ArrowRight => "Right",
        Code::PageUp => "Page_Up",
        Code::PageDown => "Page_Down",
        Code::Home => "Home",
        Code::End => "End",
        Code::Insert => "Insert",
        Code::Delete => "Delete",
        Code::Backspace => "BackSpace",
        Code::Enter => "Return",
        Code::Escape => "Escape",
        Code::Tab => "Tab",
        Code::Space => "space",
        Code::Minus => "minus",
        Code::Equal => "equal",
        Code::Comma => "comma",
        Code::Period => "period",
        Code::Slash => "slash",
        Code::Backslash => "backslash",
        Code::Semicolon => "semicolon",
        Code::Quote => "apostrophe",
        Code::Backquote => "grave",
        Code::BracketLeft => "bracketleft",
        Code::BracketRight => "bracketright",
        Code::NumpadAdd => "KP_Add",
        Code::NumpadSubtract => "KP_Subtract",
        Code::NumpadMultiply => "KP_Multiply",
        Code::NumpadDivide => "KP_Divide",
        Code::NumpadDecimal => "KP_Decimal",
        Code::NumpadEnter => "KP_Enter",
        _ => {
            return name
                .strip_prefix("Numpad")
                .map(|digit| format!("KP_{digit}"))
        }
    };
    Some(named.into())
}

#[cfg(test)]
mod tests {
    use super::trigger;

    #[test]
    fn keys_are_written_as_the_portal_reads_them() {
        for (shortcut, expected) in [
            ("F9", "F9"),
            ("PageDown", "Page_Down"),
            ("CommandOrControl+Shift+ArrowRight", "CTRL+SHIFT+Right"),
            ("Alt+B", "ALT+b"),
            ("Shift+1", "SHIFT+1"),
            ("Numpad5", "KP_5"),
        ] {
            assert_eq!(trigger(shortcut).as_deref(), Some(expected), "{shortcut}");
        }
        assert_eq!(trigger("not a key"), None);
    }
}
