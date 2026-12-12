//! macOS 14+: ScreenCaptureKit takes each screenshot already scaled to
//! thumbnail size by the window server, all of them at once.

use super::data_url::jpeg_data_url;
use super::{Found, Target, THUMB_SIZE};
use crate::screen_capture::capture::sck::{content_filter, shareable_content};
use crate::screen_capture::frame::PixelFormat;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::stream::scale::fit_even;
use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::AnyClass;
use objc2_core_graphics::{kCGColorSpaceSRGB, CGDataProvider, CGImage, CGMainDisplayID};
use objc2_core_video::kCVPixelFormatType_32BGRA;
use objc2_foundation::NSError;
use objc2_screen_capture_kit::{SCScreenshotManager, SCStreamConfiguration};
use std::sync::mpsc;

/// SCScreenshotManager exists (macOS 14+).
pub fn available() -> bool {
    AnyClass::get(c"SCScreenshotManager").is_some()
}

pub fn capture_all(targets: &[Target], tx: &mpsc::Sender<Found>) {
    // ScreenCaptureKit asserts in a process that never touched CoreGraphics.
    let _ = CGMainDisplayID();
    let content = match shareable_content() {
        Ok(content) => content,
        Err(e) => {
            // Usually the missing screen-recording permission: every source
            // is then shown without a thumbnail.
            log(Level::Debug, &format!("thumbnails: {e}"));
            return;
        }
    };
    for target in targets {
        let source = target.source;
        let filter = match content_filter(&content.0, source) {
            Ok(filter) => filter,
            Err(e) => {
                log(Level::Debug, &format!("thumbnail of {source}: {e}"));
                let _ = tx.send((source, None));
                continue;
            }
        };
        let tx = tx.clone();
        let done = RcBlock::new(move |image: *mut CGImage, error: *mut NSError| {
            let url = unsafe { image.as_ref() }.and_then(data_url);
            if url.is_none() {
                let why = unsafe { error.as_ref() }.map_or_else(
                    || "no image".into(),
                    |e| e.localizedDescription().to_string(),
                );
                log(Level::Debug, &format!("thumbnail of {source}: {why}"));
            }
            let _ = tx.send((source, url));
        });
        unsafe {
            SCScreenshotManager::captureImageWithFilter_configuration_completionHandler(
                &filter,
                &configuration(target.size),
                Some(&done),
            )
        };
    }
}

fn configuration(size: (u32, u32)) -> Retained<SCStreamConfiguration> {
    let (width, height) = fit_even(size, THUMB_SIZE);
    unsafe {
        let config = SCStreamConfiguration::new();
        config.setWidth(width as usize);
        config.setHeight(height as usize);
        config.setScalesToFit(true);
        config.setPixelFormat(kCVPixelFormatType_32BGRA);
        config.setColorSpaceName(kCGColorSpaceSRGB);
        config.setShowsCursor(false);
        config.setIgnoreShadowsSingleWindow(true);
        config
    }
}

/// The screenshot (BGRA, its rows maybe padded) as a JPEG data URL.
fn data_url(image: &CGImage) -> Option<String> {
    let width = CGImage::width(Some(image));
    let height = CGImage::height(Some(image));
    let stride = CGImage::bytes_per_row(Some(image));
    let data = CGDataProvider::data(CGImage::data_provider(Some(image)).as_deref())?;
    let packed: Vec<u8> = data
        .to_vec()
        .chunks_exact(stride)
        .take(height)
        .flat_map(|row| row[..width * 4].iter().copied())
        .collect();
    jpeg_data_url(&packed, PixelFormat::Bgra, width as u32, height as u32)
}
