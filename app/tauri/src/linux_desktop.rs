//! Linux: which display system the app runs on.

/// Runs the app through X11, also on a Wayland desktop (its XWayland): Wayland
/// lets no app choose where a window goes, so slides would open on whichever
/// screen the desktop picked. Wayland alone where there is no X11, and whatever
/// `GDK_BACKEND` says when someone set it. Before GTK starts and before any
/// thread that could read the environment.
pub fn prefer_x11() {
    let chosen = std::env::var_os("GDK_BACKEND").is_some();
    let has_x11 = std::env::var_os("DISPLAY").is_some_and(|display| !display.is_empty());
    if !chosen && has_x11 {
        std::env::set_var("GDK_BACKEND", "x11,wayland");
    }
}
