const RATE = 48_000
const HEADER_BYTES = 44
const FRAME_BYTES = 8
/** How long a feed may say that it has no sound yet. */
const NO_SOUND_YET_MS = 10_000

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

/** Opens the feed as OBS does: asked again while it answers that the card gave no sound yet (503). */
async function openFeed(port: number): Promise<Response> {
  const until = Date.now() + NO_SOUND_YET_MS
  for (;;) {
    const answer = await fetch(`http://127.0.0.1:${port}/mix.wav`)
    if (answer.status !== 503 || Date.now() > until) return answer
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
}

/**
 * What OBS hears from the feed a mix goes out on (`/mix.wav`: 48 kHz, two
 * sides of 32-bit floats), from now until `enough` says so of the frames it
 * has.
 */
export async function recordMix(
  port: number,
  enough: (frames: number) => boolean,
): Promise<Float32Array> {
  const answer = await openFeed(port)
  if (!answer.ok || !answer.body) {
    throw new Error(`No mix on port ${port}: ${answer.status}`)
  }
  const reader = answer.body.getReader()
  const parts: Uint8Array[] = []
  let frames = 0
  for (let got = 0; !enough(frames); ) {
    const { done, value } = await reader.read()
    if (done) throw new Error(`The mix ended after ${got} bytes`)
    parts.push(value)
    got += value.length
    frames = Math.max(0, Math.floor((got - HEADER_BYTES) / FRAME_BYTES))
  }
  await reader.cancel()
  const bytes = Buffer.concat(parts).subarray(
    HEADER_BYTES,
    HEADER_BYTES + frames * FRAME_BYTES,
  )
  return new Float32Array(new Uint8Array(bytes).buffer)
}

/** How loud each tone is in `seconds` of the mix. */
export async function hearMix(port: number, tones: number[], seconds = 1) {
  const heard = await recordMix(port, (frames) => frames >= seconds * RATE)
  const sound = heard.subarray(0, seconds * RATE * 2)
  return Object.fromEntries(
    tones.map((hz): [number, ToneLevel] => [
      hz,
      { left: levelOf(sound, 0, hz), right: levelOf(sound, 1, hz) },
    ]),
  ) as Record<number, ToneLevel>
}

/** The level of each tenth of a second of the sound's left side, in dB (RMS). */
export function levelsOverTime(sound: Float32Array): number[] {
  const step = RATE / 10
  const levels: number[] = []
  for (let from = 0; (from + step) * 2 <= sound.length; from += step) {
    let power = 0
    for (let i = from; i < from + step; i++) power += (sound[i * 2] ?? 0) ** 2
    levels.push(10 * Math.log10(power / step + 1e-12))
  }
  return levels
}
