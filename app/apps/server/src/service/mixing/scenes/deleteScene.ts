import { eq } from 'drizzle-orm'

import { keepDeletedScene } from './deletedScenes'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a snapshot or a backup, kept a while for its Undo (undeleteScene); false when there was none. */
export function deleteScene(id: number): boolean {
  const [row] = getDatabase()
    .delete(mixingScenes)
    .where(eq(mixingScenes.id, id))
    .returning()
    .all()
  if (!row) return false
  keepDeletedScene(row)
  emitMixingEvent({ type: 'scenes' })
  return true
}
