import { getSoundNote } from './getSoundNote'
import { requireNoteEditable } from './requireNoteEditable'
import type { NotePatch, SoundNote } from './types'
import { upsertSoundNote } from './upsertSoundNote'
import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'
import { emitMixingEvent } from '../mixingEvents'

/** Rewrites a note: fields left out stay, null clears why or event. */
export function updateSoundNote(
  noteId: string,
  patch: NotePatch,
  caller: ToolCaller,
): SoundNote {
  const note = getSoundNote(noteId)
  requireNoteEditable(note, caller)
  const text = patch.text === undefined ? note.text : patch.text.trim()
  if (!text) throw new MixingInputError('The note is empty: delete it instead')
  const optional = (value: string | null | undefined, was: string | null) =>
    value === undefined ? was : value?.trim() || null
  const updated: SoundNote = {
    ...note,
    text,
    kind: patch.kind ?? note.kind,
    why: optional(patch.why, note.why),
    event: optional(patch.event, note.event),
    editedAt: Date.now(),
  }
  upsertSoundNote(updated)
  emitMixingEvent({ type: 'notes' })
  return updated
}
