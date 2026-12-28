/** The quietest peak a lane draws above its centre line: about a whisper on a vocal mic. */
export const FLOOR_DB = -48

/**
 * A peak (0..1 of full scale) as a part of the lane's height, on a dB scale:
 * a quiet speaking voice at -30 dBFS fills over a third, so the sermon shows,
 * not only the band.
 */
export function waveformHeight(peak: number): number {
  if (peak <= 0) return 0
  const db = 20 * Math.log10(peak)
  return Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB))
}
