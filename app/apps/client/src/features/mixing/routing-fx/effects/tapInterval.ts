/** Taps further apart than this start a new count. */
export const TAP_RESET_MS = 2000
/** How many of the latest taps' gaps are averaged. */
const TAP_GAPS = 4

/** The beat the taps give, in ms (the average of their latest gaps); null before a second tap. */
export function tapInterval(taps: number[]): number | null {
  const recent = taps.slice(-(TAP_GAPS + 1))
  if (recent.length < 2) return null
  const first = recent[0] ?? 0
  const last = recent.at(-1) ?? first
  return (last - first) / (recent.length - 1)
}
