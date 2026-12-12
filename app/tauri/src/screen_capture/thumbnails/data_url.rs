use crate::screen_capture::frame::PixelFormat;
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::stream::jpeg::encode_pixels;
use base64::Engine;

/// Tightly packed 4-byte pixels as a `data:image/jpeg;base64,...` URL.
pub fn jpeg_data_url(
    pixels: &[u8],
    format: PixelFormat,
    width: u32,
    height: u32,
) -> Option<String> {
    let jpeg = encode_pixels(pixels, format, width, height)
        .map_err(|e| log(Level::Debug, &format!("thumbnail: {e}")))
        .ok()?;
    Some(format!(
        "data:image/jpeg;base64,{}",
        base64::engine::general_purpose::STANDARD.encode(jpeg)
    ))
}
