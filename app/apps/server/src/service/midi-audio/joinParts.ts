import type { PlayedPart } from '../verse-timing'

export const SAMPLE_RATE = 44_100
/** The last chord rings out over this long. */
export const TAIL_SECONDS = 2
/** How long a chord's fade begins before its end, where other music follows. */
const FADE_BEFORE_SECONDS = 0.4
/** The next part begins over the very end of the fade. */
const FADE_OVER_SECONDS = 0.2
/** The next part begins softer, and is at its full sound this much later. */
const SOFT_START = 0.4
const SOFT_SECONDS = 0.5
/** Nothing starts in the middle of a wave: that clicks. */
const CLICK_SECONDS = 0.005

const samplesOf = (seconds: number) => Math.round(seconds * SAMPLE_RATE)

/** From 1 to 0, gently at both ends. */
const fadeOut = (progress: number) =>
  0.5 + 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, progress)))

/**
 * The parts one after another in one channel: each one's last chord fades away
 * while the music takes its breath, and the next one starts softly.
 * `rendered` has the file played until the end of each part.
 */
export function joinParts(
  parts: readonly PlayedPart[],
  rendered: ReadonlyMap<number, Float32Array>,
): Float32Array {
  const last = parts.at(-1) as PlayedPart
  const audio = new Float32Array(
    samplesOf(last.at + last.to - last.from + TAIL_SECONDS),
  )
  parts.forEach((part, index) => {
    const sound = rendered.get(part.to) as Float32Array
    const next = parts[index + 1]
    const seconds = part.to - part.from
    const fadeFrom = next ? Math.max(0, seconds - FADE_BEFORE_SECONDS) : seconds
    const fadeTo = next
      ? next.at + FADE_OVER_SECONDS - part.at
      : seconds + TAIL_SECONDS
    const from = samplesOf(part.from)
    const at = samplesOf(part.at)
    const count = Math.min(
      samplesOf(fadeTo),
      sound.length - from,
      audio.length - at,
    )
    for (let i = 0; i < count; i++) {
      const second = i / SAMPLE_RATE
      let gain = fadeOut((second - fadeFrom) / (fadeTo - fadeFrom))
      if (index > 0 && second < SOFT_SECONDS) {
        gain *= SOFT_START + (1 - SOFT_START) * (second / SOFT_SECONDS)
      }
      if (part.from > 0 && second < CLICK_SECONDS) {
        gain *= second / CLICK_SECONDS
      }
      audio[at + i] =
        (audio[at + i] as number) + (sound[from + i] as number) * gain
    }
  })
  return audio
}
