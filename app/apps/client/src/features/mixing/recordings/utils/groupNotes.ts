import type { RecordingNote } from '../types'

/** Notes in time order, those closer than `apartMs` to the first of them together: their dots would cover each other. */
export function groupNotes(
  notes: RecordingNote[],
  apartMs: number,
): RecordingNote[][] {
  const inOrder = [...notes].sort((a, b) => (a.atMs ?? 0) - (b.atMs ?? 0))
  const groups: RecordingNote[][] = []
  for (const note of inOrder) {
    const group = groups.at(-1)
    if (group && (note.atMs ?? 0) - (group[0]?.atMs ?? 0) < apartMs) {
      group.push(note)
    } else {
      groups.push([note])
    }
  }
  return groups
}
