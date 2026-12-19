import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingPlaybooks } from '../../../db/schema/mixing-playbooks'
import { emitMixingEvent } from '../mixingEvents'

/** Removes a user's or customized playbook; false when there was none. */
export function deleteStoredPlaybook(id: string): boolean {
  const deleted = getDatabase()
    .delete(mixingPlaybooks)
    .where(eq(mixingPlaybooks.id, id))
    .returning({ id: mixingPlaybooks.id })
    .all()
  if (deleted.length === 0) return false
  emitMixingEvent({ type: 'playbooks' })
  return true
}
