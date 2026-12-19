/** The analyser's bands span 20 Hz to 18.66 kHz on a log scale (the console's own). */
const RTA_MIN_F = 20
const RTA_MAX_F = 18660

const bands = new Map<number, number[]>()

/** The centre frequency of each of `count` bands (computed once per count: canvases ask every frame). */
export function rtaFrequencies(count: number): number[] {
  let frequencies = bands.get(count)
  if (!frequencies) {
    frequencies = Array.from(
      { length: count },
      (_, i) =>
        RTA_MIN_F * (RTA_MAX_F / RTA_MIN_F) ** (i / Math.max(1, count - 1)),
    )
    bands.set(count, frequencies)
  }
  return frequencies
}

/** The quietest band an analyser draws. */
export const RTA_FLOOR_DB = -80

/** A band's height, 0 (floor) to 1 (full scale). */
export const rtaPosition = (db: number) =>
  Math.min(1, Math.max(0, (db - RTA_FLOOR_DB) / -RTA_FLOOR_DB))

/** Where a frequency sits across a 20 Hz – 20 kHz log axis, 0 to 1 (the EQ curve's axis). */
export const frequencyPosition = (f: number) =>
  Math.log(f / 20) / Math.log(1000)

/** Where frequency `f` falls among `count` analyser bands, as a fractional band index (the inverse of rtaFrequencies). */
export const rtaBandAt = (f: number, count: number) =>
  Math.min(
    count - 1,
    Math.max(
      0,
      (Math.log(f / RTA_MIN_F) / Math.log(RTA_MAX_F / RTA_MIN_F)) * (count - 1),
    ),
  )

/** The frequency at `position` (0 to 1) across the EQ curve's 20 Hz – 20 kHz log axis (the inverse of frequencyPosition). */
export const frequencyAt = (position: number) => 20 * 1000 ** position
