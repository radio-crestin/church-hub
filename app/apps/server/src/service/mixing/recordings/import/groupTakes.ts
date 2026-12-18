import { TAKE_GAP_SECONDS } from './takeGap'
import { takeNumberOf } from './takeNumberOf'
import type { ParsedSession, SessionClip } from './types'

interface Group {
  start: number
  end: number
  numbers: Set<number>
  clips: SessionClip[]
}

/**
 * Groups every track's clips into takes (sets clip.take and session.takes): clips that overlap or follow within
 * TAKE_GAP_SECONDS go together across tracks, and a clip that doesn't overlap the group starts a new one when its
 * take number (from the file name) is one the group hasn't got. With one take or none, session.takes stays unset.
 */
export function groupTakes(session: ParsedSession): void {
  const clips = session.tracks
    .flatMap((t) => t.clips)
    .filter((c) => c.length > 0)
    .sort((a, b) => a.start - b.start)
  const groups: Group[] = []
  for (const c of clips) {
    const n = takeNumberOf(c.ref)
    const last = groups.at(-1)
    const overlaps = last !== undefined && c.start < last.end - 0.001
    const near = last !== undefined && c.start - last.end < TAKE_GAP_SECONDS
    const otherTake =
      n !== undefined &&
      last !== undefined &&
      last.numbers.size > 0 &&
      !last.numbers.has(n)
    if (last && (overlaps || (near && !otherTake))) {
      last.end = Math.max(last.end, c.start + c.length)
      if (n !== undefined) last.numbers.add(n)
      last.clips.push(c)
    } else {
      groups.push({
        start: c.start,
        end: c.start + c.length,
        numbers: new Set(n === undefined ? [] : [n]),
        clips: [c],
      })
    }
  }
  if (groups.length < 2) return
  const used = new Set<string>()
  session.takes = groups.map((g) => {
    // Named after its take number when its clips agree on one that no earlier group has.
    const number = g.numbers.size === 1 ? [...g.numbers][0] : undefined
    const id =
      number !== undefined && !used.has(String(number))
        ? String(number)
        : `at-${Math.round(g.start)}`
    used.add(id)
    for (const c of g.clips) c.take = id
    return {
      id,
      ...(id === String(number) && { number }),
      start: g.start,
      end: g.end,
      inEdit: true,
    }
  })
}
