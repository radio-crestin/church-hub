const RATE = 48_000
const HEADER_BYTES = 44
const FRAME_BYTES = 8

/** A tone's level on each side, in dB: 0 is as loud as a sine can be. */
export interface ToneLevel {
  left: number
  right: number
}

/** How loud a sine of `hz` is in one side of the sound, by Goertzel under a Hann window. */
function levelOf(sound: Float32Array, side: 0 | 1, hz: number): number {
  const frames = sound.length / 2
  let re = 0
  let im = 0
  for (let i = 0; i < frames; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / frames)
    const angle = (2 * Math.PI * hz * i) / RATE
    const sample = (sound[i * 2 + side] ?? 0) * window
    re += sample * Math.cos(angle)
    im -= sample * Math.sin(angle)
  }
  return 20 * Math.log10((4 * Math.hypot(re, im)) / frames + 1e-12)
}

/**
 * What OBS hears from the feed a mix goes out on (`/mix.wav`: 48 kHz, two
 * sides of 32-bit floats), over `seconds` of it: how loud each tone is.
 */
export async function hearMix(port: number, tones: number[], seconds = 1) {
  const wanted = HEADER_BYTES + seconds * RATE * FRAME_BYTES
  const answer = await fetch(`http://127.0.0.1:${port}/mix.wav`)
  if (!answer.ok || !answer.body) {
    throw new Error(`No mix on port ${port}: ${answer.status}`)
  }
  const reader = answer.body.getReader()
  const parts: Uint8Array[] = []
  for (let got = 0; got < wanted; ) {
    const { done, value } = await reader.read()
    if (done) throw new Error(`The mix ended after ${got} bytes`)
    parts.push(value)
    got += value.length
  }
  await reader.cancel()
  const bytes = Buffer.concat(parts).subarray(HEADER_BYTES, wanted)
  const sound = new Float32Array(new Uint8Array(bytes).buffer)
  return Object.fromEntries(
    tones.map((hz): [number, ToneLevel] => [
      hz,
      { left: levelOf(sound, 0, hz), right: levelOf(sound, 1, hz) },
    ]),
  ) as Record<number, ToneLevel>
}
