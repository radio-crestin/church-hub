//! JPEG frames, for the screens whose browser has no WebCodecs (MJPEG), and
//! for the picker's thumbnails.

use super::scale::{downscale, fit_even};
use crate::screen_capture::frame::{Frame, PixelFormat};
use image::codecs::jpeg::JpegEncoder;
use image::ExtendedColorType;

/// MJPEG viewers get at most this: it is the fallback, not the main path.
pub const MAX_WIDTH: u32 = 1920;
pub const MAX_HEIGHT: u32 = 1080;
const QUALITY: u8 = 85;

/// The frame scaled to fit within the MJPEG bounds, as JPEG.
pub fn frame_jpeg(frame: &Frame) -> Result<Vec<u8>, String> {
    let (w, h) = fit_even((frame.width, frame.height), (MAX_WIDTH, MAX_HEIGHT));
    let (pixels, format) = frame.with_cpu_pixels(|data, stride, format| {
        let size = (frame.width as usize, frame.height as usize);
        (
            downscale(data, size.0, size.1, stride, w as usize, h as usize),
            format,
        )
    });
    let (w, h) = (w.min(frame.width), h.min(frame.height));
    encode_rgb(&to_rgb(&pixels, format), w, h)
}

/// Tightly packed 4-byte pixels as JPEG.
pub fn encode_pixels(
    pixels: &[u8],
    format: PixelFormat,
    width: u32,
    height: u32,
) -> Result<Vec<u8>, String> {
    encode_rgb(&to_rgb(pixels, format), width, height)
}

fn to_rgb(pixels: &[u8], format: PixelFormat) -> Vec<u8> {
    let order = match format {
        PixelFormat::Rgba => [0, 1, 2],
        PixelFormat::Bgra => [2, 1, 0],
    };
    pixels
        .chunks_exact(4)
        .flat_map(|px| order.map(|i| px[i]))
        .collect()
}

fn encode_rgb(rgb: &[u8], width: u32, height: u32) -> Result<Vec<u8>, String> {
    let mut jpeg = Vec::new();
    JpegEncoder::new_with_quality(&mut jpeg, QUALITY)
        .encode(rgb, width, height, ExtendedColorType::Rgb8)
        .map_err(|e| format!("JPEG encode failed: {e}"))?;
    Ok(jpeg)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::screen_capture::frame::Pixels;
    use std::time::Instant;

    #[test]
    fn a_4k_bgra_frame_becomes_a_1080p_jpeg_with_true_colours() {
        let frame = Frame {
            seq: 1,
            width: 3840,
            height: 2160,
            captured_at: Instant::now(),
            // Red, as BGRA.
            pixels: Pixels::Cpu {
                data: [30u8, 30, 200, 255].repeat(3840 * 2160),
                stride: 3840 * 4,
                format: PixelFormat::Bgra,
            },
        };
        let jpeg = frame_jpeg(&frame).unwrap();
        let decoded = image::load_from_memory_with_format(&jpeg, image::ImageFormat::Jpeg)
            .unwrap()
            .into_rgb8();
        assert_eq!(decoded.dimensions(), (1920, 1080));
        let px = decoded.get_pixel(960, 540);
        assert!(
            px[0] > 180 && px[1] < 60 && px[2] < 60,
            "red survives: {px:?}"
        );
    }
}
