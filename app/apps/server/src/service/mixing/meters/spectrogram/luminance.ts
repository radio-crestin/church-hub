/** The quietest level a spectrogram tells apart from silence. */
export const FLOOR_DB = -80

/** A level as a grey (0 black for silence, 255 white for full scale): luminance only, never a rainbow. */
export function luminance(db: number): number {
  const part = Math.min(1, Math.max(0, (db - FLOOR_DB) / -FLOOR_DB))
  return Math.round(part ** 1.4 * 255)
}
