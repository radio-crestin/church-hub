import { eq } from 'drizzle-orm'

import { toSoundNote } from './toSoundNote'
import type { SoundNote } from './types'
import { getDatabase } from '../../../db'
import { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'
import { MixingInputError } from '../console/mixingErrors'

export function getSoundNote(noteId: string): SoundNote {
  const row = getDatabase()
    .select()
    .from(mixingSoundNotes)
    .where(eq(mixingSoundNotes.id, noteId))
    .get()
  if (!row) throw new MixingInputError(`Sound note "${noteId}" not found`)
  return toSoundNote(row)
}
