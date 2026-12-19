//! libopus's encoder (unsafe-libopus: libopus 1.3.1 as Rust, no C build), behind a safe type. Only for encoding
//! our own audio: its 1.3.1 decoder lacks later fixes, so nothing decodes network input with it.

use unsafe_libopus::{
    opus_encode_float, opus_encoder_create, opus_encoder_ctl_impl, opus_encoder_destroy, varargs,
    OpusEncoder, OPUS_APPLICATION_AUDIO, OPUS_OK, OPUS_SET_BITRATE_REQUEST,
    OPUS_SET_COMPLEXITY_REQUEST, OPUS_SET_SIGNAL_REQUEST, OPUS_SIGNAL_MUSIC,
};

/// Opus runs at 48 kHz here: the consoles' USB rate.
pub const SAMPLE_RATE: u32 = 48_000;
/// 10 ms packets: low latency, 100 per second.
pub const FRAME: usize = 480;
/// What one packet can take; Opus never needs more at these bitrates.
pub const MAX_PACKET: usize = 1500;

pub struct Encoder {
    state: *mut OpusEncoder,
    channels: usize,
}

// The state is owned by this value alone and used from one thread at a time.
unsafe impl Send for Encoder {}

impl Encoder {
    /// Music at `bitrate` bits per second, `channels` 1 or 2.
    pub fn new(channels: usize, bitrate: i32) -> Result<Self, String> {
        let mut error = 0;
        // SAFETY: plain values in, a pointer out that is null on failure.
        let state = unsafe {
            opus_encoder_create(
                SAMPLE_RATE as i32,
                channels as i32,
                OPUS_APPLICATION_AUDIO,
                &mut error,
            )
        };
        if state.is_null() || error != OPUS_OK {
            return Err(format!("Opus refused {channels} channels (error {error})"));
        }
        let encoder = Self { state, channels };
        encoder.set(OPUS_SET_BITRATE_REQUEST, bitrate)?;
        encoder.set(OPUS_SET_COMPLEXITY_REQUEST, 8)?;
        encoder.set(OPUS_SET_SIGNAL_REQUEST, OPUS_SIGNAL_MUSIC)?;
        Ok(encoder)
    }

    fn set(&self, request: i32, value: i32) -> Result<(), String> {
        // SAFETY: a set request takes one i32; the state is live until drop.
        let code = unsafe { opus_encoder_ctl_impl(self.state, request, varargs!(value)) };
        if code == OPUS_OK {
            Ok(())
        } else {
            Err(format!(
                "Opus refused setting {request} to {value} (error {code})"
            ))
        }
    }

    /// One packet from FRAME interleaved frames; returns its length in `out`.
    pub fn encode(&mut self, frames: &[f32], out: &mut [u8]) -> Result<usize, String> {
        assert_eq!(frames.len(), FRAME * self.channels, "one whole frame");
        // SAFETY: `frames` holds FRAME frames of `channels`, `out` is writable for its length.
        let len = unsafe {
            opus_encode_float(
                self.state,
                frames.as_ptr(),
                FRAME as i32,
                out.as_mut_ptr(),
                out.len() as i32,
            )
        };
        usize::try_from(len).map_err(|_| format!("Opus could not encode (error {len})"))
    }
}

impl Drop for Encoder {
    fn drop(&mut self) {
        // SAFETY: made by opus_encoder_create, freed once.
        unsafe { opus_encoder_destroy(self.state) }
    }
}
