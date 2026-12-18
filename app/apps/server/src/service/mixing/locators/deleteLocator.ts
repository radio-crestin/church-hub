import { eq } from 'drizzle-orm'

import { deletedLocators } from './deletedLocators'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

/** Removes a locator, kept a while for its Undo; false when there was none. */
export function deleteLocator(id: number): boolean {
  const [row] = getDatabase()
    .delete(mixingLocators)
    .where(eq(mixingLocators.id, id))
    .returning()
    .all()
  if (!row) return false
  deletedLocators.keep(row)
  emitMixingEvent({ type: 'locators' })
  return true
}
