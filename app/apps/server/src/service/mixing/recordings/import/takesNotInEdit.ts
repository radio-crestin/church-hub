import { dirname } from 'node:path'

import { baseName } from './baseName'
import { takeNumberOf } from './takeNumberOf'
import type { ParsedSession, SessionTake } from './types'

/** "Archive_Kick_Take_3.wav" → "archive_kick": what a take's files share. */
const prefixOf = (base: string) =>
  base.replace(/[_\s-]take[_\s-]?\d+\.[^.]+$/i, '').toLowerCase()

/**
 * Files beside the takes' own that look like takes of the same tracks ("<edit>_<track>_Take_<n>") but that no clip
 * plays: Waveform keeps a take's files when its clips are deleted from the edit. Listed as takes not in the edit.
 */
export function takesNotInEdit(
  session: ParsedSession,
  list: (dir: string) => string[],
): SessionTake[] {
  const played = session.tracks
    .flatMap((t) => t.clips)
    .flatMap((c) => (c.file ? [c.file] : []))
  const known = new Set(played.map((file) => file.toLowerCase()))
  const prefixes = new Set(
    played.flatMap((file) => {
      const base = baseName(file)
      return takeNumberOf(base) === undefined ? [] : [prefixOf(base)]
    }),
  )
  if (prefixes.size === 0) return []
  const byNumber = new Map<number, string[]>()
  for (const dir of new Set(played.map((file) => dirname(file)))) {
    for (const file of list(dir)) {
      const base = baseName(file)
      const n = takeNumberOf(base)
      if (n === undefined || known.has(file.toLowerCase())) continue
      if (!prefixes.has(prefixOf(base))) continue
      byNumber.set(n, [...(byNumber.get(n) ?? []), file])
    }
  }
  return [...byNumber]
    .sort((a, b) => a[0] - b[0])
    .map(([n, files]) => ({
      id: `off-${n}`,
      number: n,
      start: 0,
      end: 0,
      inEdit: false,
      files,
    }))
}
