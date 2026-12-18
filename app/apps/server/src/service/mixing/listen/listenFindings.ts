import type { HeardChannel } from './types'

/** Silence, as the loop reads it with nothing soloed. */
export const NOISE_FLOOR_DBFS = -70

const band = (ch: HeardChannel, hz: number) =>
  ch.bands.find((b) => b.hz === hz)?.db ?? -120

/** What a listen heard, in words an engineer would say. */
export function listenFindings(ch: HeardChannel): string[] {
  const found: string[] = []
  if (ch.peakDbfs > NOISE_FLOOR_DBFS) {
    if (ch.peakDbfs >= -0.5)
      found.push('It clips at the loop: turn the phones down, or the strip.')
    if (ch.noiseFloorDbfs > -50) {
      found.push(
        `The noise floor is high (${ch.noiseFloorDbfs} dBFS between phrases).`,
      )
    }
    if (band(ch, 250) - band(ch, 2000) > 12) {
      found.push('Muddy: 250 Hz sits well above 2 kHz.')
    }
    if (band(ch, 4000) - band(ch, 1000) > 6) {
      found.push('Harsh: 4 kHz sits above 1 kHz.')
    }
    if (ch.crestDb < 6)
      found.push('Squashed: little difference between peaks and the average.')
  } else {
    found.push('Silent at the loop.')
  }
  return found
}
