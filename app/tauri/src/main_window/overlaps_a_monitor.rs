use super::rect::Rect;

/// Whether enough of a window lies on one of the monitors to grab and move it:
/// at least 100 px across and 50 px down on a single monitor. Bounds remembered
/// on a monitor that has since been unplugged fail this.
pub fn overlaps_a_monitor(window: Rect, monitors: &[Rect]) -> bool {
    monitors.iter().any(|monitor| {
        overlap(window.x, window.width, monitor.x, monitor.width) >= 100
            && overlap(window.y, window.height, monitor.y, monitor.height) >= 50
    })
}

fn overlap(start: i32, length: u32, other_start: i32, other_length: u32) -> i64 {
    let end = i64::from(start) + i64::from(length);
    let other_end = i64::from(other_start) + i64::from(other_length);
    end.min(other_end) - i64::from(start.max(other_start))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LAPTOP: Rect = Rect::new(0, 0, 1920, 1080);

    #[test]
    fn a_window_on_the_screen_overlaps_it() {
        let window = Rect::new(200, 100, 1200, 800);
        assert!(overlaps_a_monitor(window, &[LAPTOP]));
    }

    #[test]
    fn a_window_left_on_an_unplugged_monitor_does_not() {
        let window = Rect::new(2200, 100, 1200, 800);
        assert!(!overlaps_a_monitor(window, &[LAPTOP]));
    }

    #[test]
    fn a_window_with_only_a_sliver_on_screen_does_not() {
        let window = Rect::new(1850, 100, 1200, 800);
        assert!(!overlaps_a_monitor(window, &[LAPTOP]));
    }
}
