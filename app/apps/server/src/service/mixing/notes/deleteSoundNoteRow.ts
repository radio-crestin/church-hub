import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingSoundNotes } from '../../../db/schema/mixing-sound-notes'

export function deleteSoundNoteRow(noteId: string): void {
  getDatabase()
    .delete(mixingSoundNotes)
    .where(eq(mixingSoundNotes.id, noteId))
    .run()
}
