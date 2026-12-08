/**
 * The share's stream messages (written by the desktop app's Rust sharer,
 * stream/messages.rs, relayed untouched by the server). Binary, first byte
 * the kind: 1 config, 2 video, 3 JPEG.
 */

export const CONFIG = 1
export const VIDEO = 2
/** Kind 3: the JPEG's bytes (a sharer without H.264, in a stream that carries them). */
export const JPEG = 3

export interface StreamConfig {
  config: VideoDecoderConfig
}

export interface StreamChunk {
  key: boolean
  /** Capture time, microseconds since the share started. */
  timestamp: number
  data: Uint8Array
}

const hex = (byte: number) => byte.toString(16).padStart(2, '0')

/** Kind 1: u16 width, u16 height (big-endian), then the avcC record. */
export function parseConfig(message: Uint8Array): StreamConfig {
  const view = new DataView(message.buffer, message.byteOffset)
  const description = message.subarray(5)
  // avcC bytes 1-3: profile, constraints, level → "avc1.PPCCLL".
  const codec = `avc1.${hex(description[1] ?? 0)}${hex(description[2] ?? 0)}${hex(description[3] ?? 0)}`
  return {
    config: {
      codec,
      description,
      codedWidth: view.getUint16(1),
      codedHeight: view.getUint16(3),
      optimizeForLatency: true,
    },
  }
}

/** Kind 2: u8 flags (bit 0: keyframe), u64 timestamp, then one AVCC access unit. */
export function parseChunk(message: Uint8Array): StreamChunk {
  const view = new DataView(message.buffer, message.byteOffset)
  return {
    key: ((message[1] ?? 0) & 1) === 1,
    timestamp: Number(view.getBigUint64(2)),
    data: message.subarray(10),
  }
}
