/** A card's sound comes this late on a computer that is only busy. */
export const BUSY_MS = 25
/** What one look counts for: a single late block doesn't say how the card's sound usually comes. */
const LOOK_WEIGHT = 0.2

let usualMs: number | null = null

/** Notes how late the card's sound came at worst since the last look; a computer that stalled is no usual one. */
export function noteLate(lateMs: number): void {
  if (lateMs >= BUSY_MS) return
  usualMs =
    usualMs === null ? lateMs : usualMs + (lateMs - usualMs) * LOOK_WEIGHT
}

/** How late the card's sound usually comes at worst between two looks, in ms: here, and so in OBS too. */
export const usuallyLate = (): number => usualMs ?? 0
