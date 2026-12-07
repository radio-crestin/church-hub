/**
 * IMA ADPCM: 16-bit PCM at 4 bits a sample, a quarter of the bytes, cheap
 * to encode and decode. Listeners that ask for it (listenerPageHtml's
 * 'preferences') get the translated audio this way: 96 kbit/s at 24 kHz
 * instead of 512 for base64 PCM in JSON.
 *
 * A frame is self-contained: 4 bytes of header (the predictor, int16 LE;
 * the step index; 0) then two samples a byte, low nibble first. The
 * listener page's decoder mirrors decodeFrame.
 */
const STEPS = [
  7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
  50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
  253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
  1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
  3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
  11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
  32767,
]
const INDEX_STEP = [-1, -1, -1, -1, 2, 4, 6, 8]
export const ADPCM_HEADER_BYTES = 4

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

interface State {
  predictor: number
  index: number
}

/** The nibble for `sample`, moving `state` on as the decoder will. */
function encodeSample(sample: number, state: State): number {
  let step = STEPS[state.index] as number
  let diff = sample - state.predictor
  let nibble = 0
  if (diff < 0) {
    nibble = 8
    diff = -diff
  }
  let delta = step >> 3
  for (const bit of [4, 2, 1]) {
    if (diff >= step) {
      nibble |= bit
      diff -= step
      delta += step
    }
    step >>= 1
  }
  advance(state, nibble, delta)
  return nibble
}

function advance(state: State, nibble: number, delta: number) {
  state.predictor = clamp(
    state.predictor + (nibble & 8 ? -delta : delta),
    -32768,
    32767,
  )
  state.index = clamp(
    state.index + (INDEX_STEP[nibble & 7] as number),
    0,
    STEPS.length - 1,
  )
}

/**
 * An encoder for one stream (one translation target): it carries its state
 * from frame to frame, and each frame's header lets a listener start
 * anywhere.
 */
export function createAdpcmEncoder() {
  const state: State = { predictor: 0, index: 0 }
  return (pcm: Buffer): Buffer => {
    const samples = Math.floor(pcm.length / 2)
    const frame = Buffer.alloc(ADPCM_HEADER_BYTES + Math.ceil(samples / 2))
    frame.writeInt16LE(state.predictor, 0)
    frame.writeUInt8(state.index, 2)
    for (let i = 0; i < samples; i++) {
      const nibble = encodeSample(pcm.readInt16LE(i * 2), state)
      const at = ADPCM_HEADER_BYTES + (i >> 1)
      frame[at] = (frame[at] as number) | (i & 1 ? nibble << 4 : nibble)
    }
    return frame
  }
}

/** The 16-bit samples in a frame (as the listener page decodes them). */
export function decodeFrame(frame: Uint8Array): Int16Array {
  const view = new DataView(frame.buffer, frame.byteOffset, frame.byteLength)
  const state = { predictor: view.getInt16(0, true), index: view.getUint8(2) }
  const samples = new Int16Array((frame.length - ADPCM_HEADER_BYTES) * 2)
  for (let i = 0; i < samples.length; i++) {
    const byte = frame[ADPCM_HEADER_BYTES + (i >> 1)] as number
    const nibble = i & 1 ? byte >> 4 : byte & 15
    const step = STEPS[state.index] as number
    let delta = step >> 3
    if (nibble & 4) delta += step
    if (nibble & 2) delta += step >> 1
    if (nibble & 1) delta += step >> 2
    advance(state, nibble, delta)
    samples[i] = state.predictor
  }
  return samples
}
