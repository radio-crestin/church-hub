//! What the screens that get a page's picture see of it once a section is chosen.

use super::picture::Taken;
use super::section::Section;
use crate::screen_capture::frame::Pixels;

/// The section of a picture of the whole page, not a line of what is beside it.
pub fn cut_out(picture: &Taken, section: Section) -> Option<Taken> {
    #[allow(irrefutable_let_patterns)]
    let Pixels::Cpu {
        data,
        stride,
        format,
    } = &picture.pixels
    else {
        return None;
    };
    let between = |from: f64, size: f64, all: u32| {
        let all_of = f64::from(all);
        let from_line = (from * all_of).ceil() as usize;
        from_line..(((from + size) * all_of).floor() as usize).min(all as usize)
    };
    let columns = between(section.x, section.width, picture.width);
    let rows = between(section.y, section.height, picture.height);
    if columns.is_empty() || rows.is_empty() {
        return None;
    }
    let (width, height) = (columns.len(), rows.len());
    let mut cut = Vec::with_capacity(width * height * 4);
    for row in rows {
        let start = row * stride;
        cut.extend_from_slice(&data[start + columns.start * 4..start + columns.end * 4]);
    }
    Some(Taken {
        width: width as u32,
        height: height as u32,
        pixels: Pixels::Cpu {
            data: cut,
            stride: width * 4,
            format: *format,
        },
    })
}
