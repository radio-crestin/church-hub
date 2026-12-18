const MIN_HZ = 20
const MAX_HZ = 20000
const SPAN = Math.log(MAX_HZ / MIN_HZ)

/** Where a frequency sits on a 20 Hz – 20 kHz log axis this wide. */
export const hzToX = (hz: number, width: number) =>
  (Math.log(Math.max(MIN_HZ, Math.min(MAX_HZ, hz)) / MIN_HZ) / SPAN) * width

/** The frequency at this point of the axis. */
export const xToHz = (x: number, width: number) =>
  MIN_HZ * Math.exp((Math.max(0, Math.min(width, x)) / width) * SPAN)
