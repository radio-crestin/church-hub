import { EDITED_MARK, NOTES_MARK } from './memoryText'
import { trimBlank } from './trimBlank'

export interface ParsedSummary {
  kind: 'generated' | 'edited'
  text: string
  notes: string
  editedOn?: string
  dataHash?: string
}

/** A summary section's body as the markdown has it: its mark, its text and the notes under it. */
export function parseSummary(body: string): ParsedSummary {
  const lines = body.split('\n')
  const markIndex = lines.findIndex((line) => line.trim() !== '')
  const mark = markIndex >= 0 ? (lines[markIndex]?.trim() ?? '') : ''
  const edited = EDITED_MARK.exec(mark)
  const rest = mark.startsWith('<!--') ? lines.slice(markIndex + 1) : lines
  const notesAt = rest.findIndex((line) => line.trim() === NOTES_MARK)
  const text = trimBlank(notesAt >= 0 ? rest.slice(0, notesAt) : rest)
  const notes = notesAt >= 0 ? trimBlank(rest.slice(notesAt + 1)) : ''
  if (!edited) return { kind: 'generated', text, notes }
  return {
    kind: 'edited',
    text,
    notes,
    editedOn: edited[1],
    dataHash: edited[3],
  }
}
