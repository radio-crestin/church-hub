import type { Cue, TextChange } from './types'

/**
 * The text on screen between `from` and `to` (epoch ms), as cues timed in
 * seconds from `origin`: each change of text starts a cue, cut at the
 * window's edges; nothing on screen is no cue. `changes` are in order.
 */
export function cuesBetween(
  changes: TextChange[],
  from: number,
  to: number,
  origin: number,
): Cue[] {
  const cues: Cue[] = []
  changes.forEach((change, index) => {
    const start = Math.max(change.at, from)
    const end = Math.min(changes[index + 1]?.at ?? to, to)
    if (!change.text || end <= start) return
    const last = cues.at(-1)
    const startSeconds = (start - origin) / 1000
    if (last && last.text === change.text && last.end === startSeconds) {
      last.end = (end - origin) / 1000
      return
    }
    cues.push({
      start: startSeconds,
      end: (end - origin) / 1000,
      text: change.text,
    })
  })
  return cues
}
