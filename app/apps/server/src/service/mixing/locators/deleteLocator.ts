import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Removes a locator; false when there was none. */
export function deleteLocator(id: number): boolean {
  const deleted = getDatabase()
    .delete(mixingLocators)
    .where(eq(mixingLocators.id, id))
    .returning({ id: mixingLocators.id })
    .all()
  if (deleted.length === 0) return false
  emitMixingEvent({ type: 'locators' })
  return true
}
