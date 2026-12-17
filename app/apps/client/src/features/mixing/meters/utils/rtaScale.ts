/** The analyser's bands span 20 Hz to 18.66 kHz on a log scale (the console's own). */
const RTA_MIN_F = 20
const RTA_MAX_F = 18660

/** The centre frequency of each of `count` bands. */
export function rtaFrequencies(count: number): number[] {
  return Array.from(
    { length: count },
    (_, i) =>
      RTA_MIN_F * (RTA_MAX_F / RTA_MIN_F) ** (i / Math.max(1, count - 1)),
  )
}

/** The quietest band an analyser draws. */
export const RTA_FLOOR_DB = -80

/** A band's height, 0 (floor) to 1 (full scale). */
export const rtaPosition = (db: number) =>
  Math.min(1, Math.max(0, (db - RTA_FLOOR_DB) / -RTA_FLOOR_DB))

/** Where a frequency sits across a 20 Hz – 20 kHz log axis, 0 to 1 (the EQ curve's axis). */
export const frequencyPosition = (f: number) =>
  Math.log(f / 20) / Math.log(1000)
