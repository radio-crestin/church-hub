/** A test's: how late the card's sound comes, instead of what a computer busy with other tests measures. */
let pretended: number | null = null

export function pretendLate(lateMs: number | null): void {
  pretended = lateMs
}

/** How late the card's sound came at worst since the last look, in ms; null: not known. */
export const cardLateness = (measuredMs?: number): number | null =>
  pretended ?? measuredMs ?? null
