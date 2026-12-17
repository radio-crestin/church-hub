/** Steps of a log slider's travel: fine enough for a frequency, coarse enough for a key press. */
export const LOG_STEPS = 1000

/** A log setting's value (20 Hz to 20 kHz) as a slider position (0 to LOG_STEPS), and back. */
export function toLogPosition(value: number, min: number, max: number): number {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const clamped = Math.min(hi, Math.max(lo, value))
  return Math.round((Math.log(clamped / lo) / Math.log(hi / lo)) * LOG_STEPS)
}

export function fromLogPosition(position: number, min: number, max: number) {
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  const value = lo * (hi / lo) ** (position / LOG_STEPS)
  return Number(value.toPrecision(3))
}
