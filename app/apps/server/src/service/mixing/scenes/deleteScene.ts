import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a snapshot or a backup; false when there was none. */
export function deleteScene(id: number): boolean {
  const deleted = getDatabase()
    .delete(mixingScenes)
    .where(eq(mixingScenes.id, id))
    .returning({ id: mixingScenes.id })
    .all()
  if (deleted.length === 0) return false
  emitMixingEvent({ type: 'scenes' })
  return true
}
