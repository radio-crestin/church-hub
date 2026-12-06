use super::rect::Rect;

/// Share of the work area the main window fills, in width and height, when it
/// has no remembered bounds. The main screen is a dense three-panel tool
/// (songs, preview, bookmarks/history/programs), so it gets nearly the whole
/// screen; the 10% left over keeps it reading as a window that can be moved.
const MAIN_WINDOW_SHARE: f64 = 0.9;

/// The size the main window opened at before, in logical pixels: a floor, so a
/// mid-sized screen never gets a smaller window than it used to.
const MIN_LOGICAL_SIZE: (f64, f64) = (1200.0, 800.0);

/// Where the main window opens when it has no remembered bounds:
/// [`MAIN_WINDOW_SHARE`] of the work area (the monitor minus its taskbar, dock
/// or menu bar), centred on it. Never smaller than [`MIN_LOGICAL_SIZE`], unless
/// the work area itself is, and never larger than the work area. The client's
/// `centredWindowBounds` rule for page windows, in the physical pixels monitors
/// report.
pub fn first_launch_bounds(work_area: Rect, scale_factor: f64) -> Rect {
    let width = fit(
        f64::from(work_area.width) * MAIN_WINDOW_SHARE,
        MIN_LOGICAL_SIZE.0 * scale_factor,
        work_area.width,
    );
    let height = fit(
        f64::from(work_area.height) * MAIN_WINDOW_SHARE,
        MIN_LOGICAL_SIZE.1 * scale_factor,
        work_area.height,
    );
    Rect {
        x: work_area.x + ((work_area.width - width) / 2) as i32,
        y: work_area.y + ((work_area.height - height) / 2) as i32,
        width,
        height,
    }
}

fn fit(wanted: f64, min: f64, max: u32) -> u32 {
    wanted.max(min).min(f64::from(max)).round() as u32
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fills_ninety_percent_of_a_large_work_area_centred() {
        // A 1920×1080 Windows screen with a 40 px taskbar.
        let work_area = Rect::new(0, 0, 1920, 1040);
        assert_eq!(
            first_launch_bounds(work_area, 1.0),
            Rect::new(96, 52, 1728, 936)
        );
    }

    #[test]
    fn keeps_the_old_size_as_a_floor_in_logical_pixels() {
        // A 1440×900 Retina MacBook: 2880×1750 physical below a 25 pt menu bar.
        let work_area = Rect::new(0, 50, 2880, 1750);
        assert_eq!(
            first_launch_bounds(work_area, 2.0),
            Rect::new(144, 125, 2592, 1600)
        );
    }

    #[test]
    fn never_exceeds_a_work_area_smaller_than_the_floor() {
        let work_area = Rect::new(0, 0, 1024, 728);
        assert_eq!(first_launch_bounds(work_area, 1.0), work_area);
    }

    #[test]
    fn always_fills_at_least_80_percent_and_stays_inside_the_work_area() {
        // (work area in physical pixels, scale factor): screen minus the
        // menu bar, Dock or taskbar.
        let screens = [
            (Rect::new(0, 50, 2880, 1750), 2.0),   // 1440×900 Retina MacBook
            (Rect::new(0, 0, 1920, 1040), 1.0),    // 1920×1080, Windows taskbar
            (Rect::new(0, 0, 3200, 1740), 1.25),   // 2560×1440 at 125%
            (Rect::new(0, 0, 1366, 728), 1.0),     // 1366×768 laptop
            (Rect::new(0, 60, 7680, 4260), 2.0),   // 7680×4320 at 200%
            (Rect::new(164, 60, 3676, 2100), 2.0), // 1920×1080 @2x, Dock on the left
        ];
        for (work_area, scale_factor) in screens {
            let bounds = first_launch_bounds(work_area, scale_factor);
            assert!(
                bounds.width * 5 >= work_area.width * 4
                    && bounds.height * 5 >= work_area.height * 4,
                "{bounds:?} is under 80% of {work_area:?}"
            );
            assert!(bounds.x >= work_area.x && bounds.y >= work_area.y);
            assert!(bounds.x + bounds.width as i32 <= work_area.x + work_area.width as i32);
            assert!(bounds.y + bounds.height as i32 <= work_area.y + work_area.height as i32);
        }
    }

    #[test]
    fn centres_on_a_secondary_monitor() {
        let work_area = Rect::new(-2560, 0, 2560, 1440);
        assert_eq!(
            first_launch_bounds(work_area, 1.0),
            Rect::new(-2432, 72, 2304, 1296)
        );
    }
}
