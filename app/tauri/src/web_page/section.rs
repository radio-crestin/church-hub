//! The section of a web page the screens show. The page itself is made larger,
//! its layout as it was, so that the section fills the page's place and its text
//! stays sharp; the rest of the page is cut away.

use crate::page_area::LogicalRect;
use serde::Deserialize;

/// A section, as parts of the page's width and height (0-1).
#[derive(Debug, Clone, Copy, Deserialize, PartialEq)]
pub struct Section {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

/// How a page is shown.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct View {
    /// The part of its window it has.
    pub place: LogicalRect,
    /// As a browser's, 1 for a page as it is.
    pub zoom: f64,
    pub section: Option<Section>,
}

/// Where a page lies for its view.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Lies {
    /// The whole page, in its window.
    pub page: LogicalRect,
    /// Its zoom, the section's own included.
    pub zoom: f64,
    /// All that is seen of it, from the page's own corner; None: the whole page.
    pub seen: Option<LogicalRect>,
}

/// The most a browser makes a page larger (Chromium's limit).
const LARGEST_ZOOM: f64 = 5.0;
/// The widest a page is drawn: a graphics card holds little more.
const WIDEST: f64 = 9600.0;

impl View {
    pub fn lies(&self) -> Lies {
        let View {
            place,
            zoom,
            section,
        } = *self;
        let Some(section) = section else {
            return Lies {
                page: place,
                zoom,
                seen: None,
            };
        };
        let scale = (1.0 / section.width)
            .min(1.0 / section.height)
            .min(LARGEST_ZOOM / zoom)
            .min(WIDEST / place.width)
            .max(1.0);
        // As wide as whole pixels: the page is laid out as it was, to the pixel.
        let scale = (place.width * scale).floor() / place.width;
        let (width, height) = (place.width * scale, place.height * scale);
        let seen = LogicalRect {
            x: section.x * width,
            y: section.y * height,
            width: section.width * width,
            height: section.height * height,
        };
        // In the middle of its place, black around it where its shape differs.
        let page = LogicalRect {
            x: place.x + (place.width - seen.width) / 2.0 - seen.x,
            y: place.y + (place.height - seen.height) / 2.0 - seen.y,
            width,
            height,
        };
        Lies {
            page,
            zoom: zoom * scale,
            seen: Some(seen),
        }
    }
}

/// Nothing of a page.
pub const NOTHING: LogicalRect = LogicalRect {
    x: 0.0,
    y: 0.0,
    width: 0.0,
    height: 0.0,
};
