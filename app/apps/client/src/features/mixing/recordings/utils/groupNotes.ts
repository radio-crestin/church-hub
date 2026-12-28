import type { RecordingNote } from '../types'

export interface NoteGroup {
  /** Where its dot goes, in px of the timeline. */
  x: number
  notes: RecordingNote[]
}

/** The notes from left to right by where their dots go (`xOf`), those nearer than `apartPx` to the first of them together: their dots would cover each other. */
export function groupNotes(
  notes: RecordingNote[],
  xOf: (note: RecordingNote) => number,
  apartPx: number,
): NoteGroup[] {
  const groups: NoteGroup[] = []
  const inOrder = [...notes].sort((a, b) => (a.atMs ?? 0) - (b.atMs ?? 0))
  for (const note of inOrder) {
    const x = xOf(note)
    const group = groups.at(-1)
    if (group && x - group.x < apartPx) group.notes.push(note)
    else groups.push({ x, notes: [note] })
  }
  return groups
}
