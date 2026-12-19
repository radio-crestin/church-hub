import { noteMoment } from './noteMoment'
import { requireNoteSubject } from './requireNoteSubject'
import { requireSong } from './requireSong'
import { stripKey } from './stripKey'
import type { NoteInput, SoundNote } from './types'
import { upsertSoundNote } from './upsertSoundNote'
import { MixingInputError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'
import { requireRoom } from '../memory'
import { emitMixingEvent } from '../mixingEvents'

const clean = (text: string | undefined) => text?.trim() || null

/** Writes a sound note as the caller: on a strip, a song or just a moment, in a room (the main one by default). */
export function addSoundNote(input: NoteInput, caller: ToolCaller): SoundNote {
  const text = input.text.trim()
  if (!text) throw new MixingInputError('The note is empty')
  if (input.songId !== undefined) requireSong(input.songId)
  requireNoteSubject(input)
  const at = noteMoment(input.at, input.date)
  const now = Date.now()
  const note: SoundNote = {
    id: crypto.randomUUID(),
    kind: input.kind,
    text,
    why: clean(input.why),
    event: clean(input.event),
    author: caller.kind,
    agent: caller.kind === 'agent' ? caller.agent : null,
    at,
    date: new Date(at).toISOString(),
    strip: input.strip === undefined ? null : stripKey(input.strip),
    songId: input.songId ?? null,
    performerId: clean(input.performerId),
    bandId: clean(input.bandId),
    bandSongId: clean(input.bandSongId),
    roomId: requireRoom(input.roomId).id,
    createdAt: now,
    editedAt: null,
  }
  upsertSoundNote(note)
  emitMixingEvent({ type: 'notes' })
  return note
}
