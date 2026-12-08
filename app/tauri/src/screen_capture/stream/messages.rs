//! The share's wire format on the ingest websocket (and, relayed untouched,
//! on the viewers' sockets; the client's `shareStreamMessages.ts` reads it).
//!
//! Binary messages, first byte the kind:
//! - 1 config: u16 width, u16 height (big-endian), then the avcC record.
//! - 2 video: u8 flags (bit 0: keyframe), u64 capture time in µs since the
//!   share started, then one access unit in AVCC (4-byte lengths).
//! - 3 jpeg: one JPEG frame, for viewers without WebCodecs.
//! - 4 no video: no payload. The H.264 encoder failed for good; from now on
//!   only JPEG comes, so the screens switch to MJPEG.
//!
//! Text messages from the sidecar: JSON `Control`.

use serde::Deserialize;

pub const CONFIG: u8 = 1;
pub const VIDEO: u8 = 2;
pub const JPEG: u8 = 3;
pub const NO_VIDEO: u8 = 4;

pub fn config(width: u32, height: u32, avcc: &[u8]) -> Vec<u8> {
    let mut message = Vec::with_capacity(5 + avcc.len());
    message.push(CONFIG);
    message.extend_from_slice(&(width as u16).to_be_bytes());
    message.extend_from_slice(&(height as u16).to_be_bytes());
    message.extend_from_slice(avcc);
    message
}

pub fn video(key: bool, timestamp_us: u64, access_unit: &[u8]) -> Vec<u8> {
    let mut message = Vec::with_capacity(10 + access_unit.len());
    message.push(VIDEO);
    message.push(key as u8);
    message.extend_from_slice(&timestamp_us.to_be_bytes());
    message.extend_from_slice(access_unit);
    message
}

pub fn jpeg(jpeg: &[u8]) -> Vec<u8> {
    let mut message = Vec::with_capacity(1 + jpeg.len());
    message.push(JPEG);
    message.extend_from_slice(jpeg);
    message
}

pub fn no_video() -> Vec<u8> {
    vec![NO_VIDEO]
}

/// What the sidecar tells the sharer.
#[derive(Debug, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Control {
    /// Who is watching: H.264 viewers (and the largest of their sizes, in
    /// device pixels) and MJPEG viewers.
    #[serde(rename_all = "camelCase")]
    Viewers {
        video: u32,
        mjpeg: u32,
        max_width: u32,
        max_height: u32,
    },
    /// A viewer joined or lost frames: the next frame must be a keyframe.
    Keyframe,
    /// A viewer couldn't keep up and frames were dropped for it.
    Congested,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn frames_messages_with_their_headers() {
        assert_eq!(config(1920, 1080, &[9]), vec![1, 0x07, 0x80, 0x04, 0x38, 9]);
        assert_eq!(
            video(true, 258, &[7, 7]),
            vec![2, 1, 0, 0, 0, 0, 0, 0, 1, 2, 7, 7]
        );
        assert_eq!(jpeg(&[0xFF, 0xD8]), vec![3, 0xFF, 0xD8]);
    }

    #[test]
    fn parses_the_sidecars_control_messages() {
        let viewers: Control = serde_json::from_str(
            r#"{"type":"viewers","video":2,"mjpeg":0,"maxWidth":1920,"maxHeight":1080}"#,
        )
        .unwrap();
        assert_eq!(
            viewers,
            Control::Viewers {
                video: 2,
                mjpeg: 0,
                max_width: 1920,
                max_height: 1080
            }
        );
        let key: Control = serde_json::from_str(r#"{"type":"keyframe"}"#).unwrap();
        assert_eq!(key, Control::Keyframe);
    }
}
