//! H.264 in software with OpenH264 (built from source, every platform),
//! in its screen-content real-time mode: no B-frames, constant bitrate,
//! BT.709. The frame is box-scaled to the encoder's size first.

use super::{EncodedFrame, EncoderSettings, VideoEncoder};
use crate::screen_capture::frame::{Frame, PixelFormat};
use crate::screen_capture::log::{log, Level};
use crate::screen_capture::stream::avc::{annexb_to_avcc, avcc_config};
use crate::screen_capture::stream::scale::downscale;
use openh264::encoder::{
    BitRate, Encoder, EncoderConfig, FrameRate, FrameType, IntraFramePeriod, RateControlMode,
    UsageType, VuiConfig,
};
use openh264::formats::{BgraSliceU8, RgbaSliceU8, YUVBuffer};
use openh264::OpenH264API;

/// A bitrate change smaller than this waits: applying one restarts the
/// encoder (OpenH264's own runtime option isn't exposed by the crate).
const BITRATE_STEP: f64 = 0.25;

pub struct SoftwareEncoder {
    encoder: Encoder,
    settings: EncoderSettings,
}

fn create(settings: EncoderSettings) -> Result<Encoder, String> {
    let config = EncoderConfig::new()
        .usage_type(UsageType::ScreenContentRealTime)
        .rate_control_mode(RateControlMode::Bitrate)
        .bitrate(BitRate::from_bps(settings.bitrate))
        .max_frame_rate(FrameRate::from_hz(settings.fps as f32))
        .intra_frame_period(IntraFramePeriod::from_num_frames(settings.fps * 4))
        .skip_frames(false)
        .vui(VuiConfig::bt709());
    Encoder::with_api_config(OpenH264API::from_source(), config).map_err(|e| e.to_string())
}

impl SoftwareEncoder {
    pub fn new(settings: EncoderSettings) -> Result<SoftwareEncoder, String> {
        let encoder = create(settings)?;
        log(
            Level::Info,
            &format!(
                "H.264 (OpenH264) {}x{} at {} fps, {} kbit/s",
                settings.width,
                settings.height,
                settings.fps,
                settings.bitrate / 1000
            ),
        );
        Ok(SoftwareEncoder { encoder, settings })
    }
}

impl VideoEncoder for SoftwareEncoder {
    fn encode(&mut self, frame: &Frame, force_key: bool) -> Result<Option<EncodedFrame>, String> {
        let (w, h) = (self.settings.width as usize, self.settings.height as usize);
        let (pixels, format) = frame.with_cpu_pixels(|data, stride, format| {
            (
                downscale(
                    data,
                    frame.width as usize,
                    frame.height as usize,
                    stride,
                    w,
                    h,
                ),
                format,
            )
        });
        // downscale never scales up: a smaller frame keeps its own size.
        let size = (w.min(frame.width as usize), h.min(frame.height as usize));
        let yuv = match format {
            PixelFormat::Bgra => YUVBuffer::from_bgra8_source(BgraSliceU8::new(&pixels, size)),
            PixelFormat::Rgba => YUVBuffer::from_rgba8_source(RgbaSliceU8::new(&pixels, size)),
        };
        if force_key {
            self.encoder.force_intra_frame();
        }
        let stream = self.encoder.encode(&yuv).map_err(|e| e.to_string())?;
        if matches!(stream.frame_type(), FrameType::Skip | FrameType::Invalid) {
            return Ok(None);
        }
        let key = matches!(stream.frame_type(), FrameType::IDR);
        let unit = annexb_to_avcc(&stream.to_vec());
        let config = match (&unit.sps, &unit.pps) {
            (Some(sps), Some(pps)) => Some(avcc_config(sps, pps)),
            _ => None,
        };
        Ok(Some(EncodedFrame {
            data: unit.data,
            key,
            config,
        }))
    }

    fn set_bitrate(&mut self, bits_per_second: u32) {
        let change = (bits_per_second as f64 / self.settings.bitrate as f64 - 1.0).abs();
        if change < BITRATE_STEP {
            return;
        }
        let settings = EncoderSettings {
            bitrate: bits_per_second,
            ..self.settings
        };
        match create(settings) {
            Ok(encoder) => {
                self.encoder = encoder;
                self.settings = settings;
            }
            Err(e) => log(Level::Warning, &format!("H.264 bitrate not changed: {e}")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::screen_capture::frame::Pixels;
    use std::time::Instant;

    #[test]
    fn encodes_a_keyframe_with_its_configuration() {
        let settings = EncoderSettings {
            width: 320,
            height: 180,
            fps: 30,
            bitrate: 1_000_000,
        };
        let mut encoder = SoftwareEncoder::new(settings).unwrap();
        let frame = Frame {
            seq: 1,
            width: 640,
            height: 360,
            captured_at: Instant::now(),
            pixels: Pixels::Cpu {
                data: [40u8, 200, 90, 255].repeat(640 * 360),
                stride: 640 * 4,
                format: PixelFormat::Bgra,
            },
        };
        let first = encoder.encode(&frame, true).unwrap().expect("a frame");
        assert!(first.key);
        let config = first.config.expect("avcC with the keyframe");
        assert_eq!(config[0], 1);
        // AVCC: a 4-byte length, then a NAL unit.
        let length = u32::from_be_bytes(first.data[..4].try_into().unwrap()) as usize;
        assert!(length > 0 && length + 4 <= first.data.len());
    }
}
