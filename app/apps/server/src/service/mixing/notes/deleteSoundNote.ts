import { deleteSoundNoteRow } from './deleteSoundNoteRow'
import { getSoundNote } from './getSoundNote'
import { requireNoteEditable } from './requireNoteEditable'
import type { ToolCaller } from '../mcp/types'
import { emitMixingEvent } from '../mixingEvents'

export function deleteSoundNote(
  noteId: string,
  caller: ToolCaller,
): { removed: string } {
  requireNoteEditable(getSoundNote(noteId), caller)
  deleteSoundNoteRow(noteId)
  emitMixingEvent({ type: 'notes' })
  return { removed: noteId }
}
