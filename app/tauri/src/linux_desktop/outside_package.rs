//! The environment outside the AppImage's mount. Its start script points
//! libraries, modules and data into the package for everything the app starts,
//! which the web view's own processes need. The computer's programs don't: its
//! Python finds no standard library, its browser loads an older GLib. The
//! links the page opens go the same way in linux/appimage/xdg-open.

use std::ffi::OsString;

/// This process's environment without what points into the package; None when
/// the app doesn't run from an AppImage.
pub fn environment() -> Option<Vec<(OsString, OsString)>> {
    let package = std::env::var("APPDIR").ok().filter(|dir| !dir.is_empty())?;
    let kept = std::env::vars_os()
        // The package's plug-ins (video_plugins.rs), whatever path they have.
        .filter(|(name, _)| !name.to_string_lossy().starts_with("GST_"))
        .filter_map(|(name, value)| Some((name, without_package(value, &package)?)));
    Some(kept.collect())
}

/// `value` without its entries inside `package`; None when none is left.
fn without_package(value: OsString, package: &str) -> Option<OsString> {
    let Some(entries) = value.to_str().filter(|text| text.contains(package)) else {
        return Some(value);
    };
    let kept: Vec<_> = entries
        .split(':')
        .filter(|entry| !entry.is_empty() && !entry.starts_with(package))
        .collect();
    (!kept.is_empty()).then(|| kept.join(":").into())
}

#[cfg(test)]
mod tests {
    use super::without_package;

    #[test]
    fn only_what_points_into_the_package_goes() {
        let kept = |value: &str| {
            without_package(value.into(), "/tmp/.mount_ChurchA")
                .map(|value| value.into_string().unwrap())
        };
        assert_eq!(
            kept("/tmp/.mount_ChurchA/usr/share:/usr/share:/home/ana/.local/share"),
            Some("/usr/share:/home/ana/.local/share".into())
        );
        // The script leaves an empty entry behind, which means "this folder".
        assert_eq!(kept("/tmp/.mount_ChurchA/usr/lib/:"), None);
        assert_eq!(kept("/tmp/.mount_ChurchA/usr/"), None);
        assert_eq!(kept("a::b"), Some("a::b".into()));
        assert_eq!(kept(""), Some("".into()));
    }
}
