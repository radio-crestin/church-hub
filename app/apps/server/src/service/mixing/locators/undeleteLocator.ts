import { deletedLocators } from './deletedLocators'
import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * A locator removal's Undo: puts the same locator back (its id, name and
 * moment). Throws MixingNotFoundError when it was removed too long ago.
 */
export function undeleteLocator(id: number): MixLocator {
  const row = deletedLocators.take(id)
  if (!row) {
    throw new MixingNotFoundError('It was removed too long ago to bring back')
  }
  const [back] = getDatabase()
    .insert(mixingLocators)
    .values(row)
    .returning()
    .all()
  emitMixingEvent({ type: 'locators' })
  return { id: back!.id, name: back!.name, at: back!.at.getTime() }
}
