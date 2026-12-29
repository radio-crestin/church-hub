/** The console's -∞ as the drivers read it is -90 dB (X32) or -oo. */
const OFF_DB = -89

/** A console value as a factor on a sound: a switch 0 or 1, a level in dB its gain; one it didn't say is 0. */
export const strengthOf = {
  on: (value: unknown): number =>
    value === true || value === 1 || value === 'ON' ? 1 : 0,
  db: (value: unknown): number => {
    const db =
      typeof value === 'number' ? value : Number.parseFloat(String(value))
    return Number.isFinite(db) && db > OFF_DB ? 10 ** (db / 20) : 0
  },
}
