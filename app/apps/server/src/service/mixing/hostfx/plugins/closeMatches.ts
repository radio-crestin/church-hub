import { compact } from './compact'

function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0] ?? 0
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j] ?? 0
      row[j] = Math.min(
        current + 1,
        (row[j - 1] ?? 0) + 1,
        previous + (a[i - 1] === b[j - 1] ? 0 : 1),
      )
      previous = current
    }
  }
  return row[b.length] ?? 0
}

/** The candidates closest to what was asked for: containing it (or contained), then a few typos away. */
export function closeMatches(
  wanted: string,
  candidates: string[],
  limit = 5,
): string[] {
  const w = compact(wanted)
  return [...new Set(candidates)]
    .map((candidate) => {
      const c = compact(candidate)
      const score =
        w && c && (c.includes(w) || w.includes(c))
          ? 0
          : distance(w, c) / Math.max(w.length, c.length, 1)
      return { candidate, score }
    })
    .filter((m) => m.score <= 0.45)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((m) => m.candidate)
}

/** " Close: a, b." or nothing. */
export function closeText(matches: string[]): string {
  return matches.length ? ` Close: ${matches.join(', ')}.` : ''
}
