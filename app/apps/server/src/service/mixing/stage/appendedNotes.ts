import { localDate } from './localDate'
import type { NoteLine } from './types'

/**
 * What `appendNote` does to a mic's or a source's notes: one "YYYY-MM-DD:
 * text" line at the end, keeping what is there, and the same line in
 * notesLog, so the history survives someone replacing the notes.
 */
export function appendedNotes(
  existing: { notes?: string; notesLog?: NoteLine[] } | undefined,
  text: string,
  by: string,
): { notes: string; notesLog: NoteLine[] } {
  const date = localDate()
  const line = `${date}: ${text.trim()}`
  const notes = existing?.notes
    ? `${existing.notes.replace(/\s+$/, '')}\n${line}`
    : line
  return {
    notes,
    notesLog: [...(existing?.notesLog ?? []), { date, text: text.trim(), by }],
  }
}
