/** An amplitude (0..1) in dBFS, -120 for silence. */
export function toDb(amplitude: number): number {
  return amplitude > 0 ? Math.max(-120, 20 * Math.log10(amplitude)) : -120
}
