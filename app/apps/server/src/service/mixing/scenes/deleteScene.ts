import { eq } from 'drizzle-orm'

import { checkNotDefault } from './checkNotDefault'
import { deletedScenes } from './deletedScenes'
import { getDatabase } from '../../../db'
import { mixingScenes } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Deletes a snapshot or a backup, kept a while for its Undo (undeleteScene); false when there was none. A default configuration is refused. */
export function deleteScene(id: number): boolean {
  checkNotDefault(id)
  const [row] = getDatabase()
    .delete(mixingScenes)
    .where(eq(mixingScenes.id, id))
    .returning()
    .all()
  if (!row) return false
  deletedScenes.keep(row)
  emitMixingEvent({ type: 'scenes' })
  return true
}
