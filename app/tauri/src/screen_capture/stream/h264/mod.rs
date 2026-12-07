//! H.264 for the browser screens, tuned for latency: no B-frames, no
//! lookahead, keyframes on demand, a bitrate the stream adapts.
//! macOS: VideoToolbox (hardware, fed the captured IOSurface directly).
//! Windows and Linux: OpenH264 (software, screen-content mode).

// Also compiled for macOS tests, so the Windows/Linux encoder is checked here.
#[cfg(any(windows, target_os = "linux", all(test, target_os = "macos")))]
pub(crate) mod openh264;
#[cfg(target_os = "macos")]
mod videotoolbox;

use crate::screen_capture::frame::Frame;

/// The largest picture and rate the encoder keeps up with in real time:
/// the media engine takes 4K at 60; OpenH264 on the CPU, 1080p at 30.
#[cfg(target_os = "macos")]
pub const ENCODER_LIMITS: ((u32, u32), u32) = ((3840, 2160), 60);
#[cfg(not(target_os = "macos"))]
pub const ENCODER_LIMITS: ((u32, u32), u32) = ((1920, 1080), 30);

pub struct EncodedFrame {
    /// One access unit, AVCC (4-byte lengths).
    pub data: Vec<u8>,
    pub key: bool,
    /// The avcC record, with every keyframe.
    pub config: Option<Vec<u8>>,
}

pub trait VideoEncoder: Send {
    /// Encodes `frame`, scaled to the encoder's size. None when the encoder
    /// dropped it (rate control).
    fn encode(&mut self, frame: &Frame, force_key: bool) -> Result<Option<EncodedFrame>, String>;
    fn set_bitrate(&mut self, bits_per_second: u32);
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EncoderSettings {
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub bitrate: u32,
}

pub fn new_encoder(settings: EncoderSettings) -> Result<Box<dyn VideoEncoder>, String> {
    #[cfg(target_os = "macos")]
    return videotoolbox::VtEncoder::new(settings).map(|e| Box::new(e) as Box<dyn VideoEncoder>);
    #[cfg(any(windows, target_os = "linux"))]
    return openh264::SoftwareEncoder::new(settings).map(|e| Box::new(e) as Box<dyn VideoEncoder>);
    #[allow(unreachable_code)]
    Err(format!("no H.264 encoder on this platform ({settings:?})"))
}
