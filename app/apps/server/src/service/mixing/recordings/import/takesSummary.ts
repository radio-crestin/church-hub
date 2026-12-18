import type { ImportTake } from './types'

/** "24 takes from 2025-03 to 2026-10; showing the newest (Take 24, 2026-10-12)". */
export function takesSummary(
  takes: ImportTake[],
  chosen: ImportTake,
  asked: boolean,
): string {
  const inEdit = takes.filter((t) => t.inEdit)
  const dates = inEdit.map((t) => t.date).filter((d): d is string => Boolean(d))
  const span = dates.length
    ? ` from ${dates[0]?.slice(0, 7)} to ${dates.at(-1)?.slice(0, 7)}`
    : ''
  const off = takes.length - inEdit.length
  const which = `${chosen.label}${chosen.date ? `, ${chosen.date.slice(0, 10)}` : ''}`
  return `${inEdit.length} takes${span}; showing ${asked ? which : `the newest (${which})`}${off ? `; ${off} more on disk, not in the edit` : ''}.`
}
