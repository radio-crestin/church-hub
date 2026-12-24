import { deletedLocators } from './deletedLocators'
import { emitLocatorChange } from './emitLocatorChange'
import { toLocator } from './toLocator'
import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'

/**
 * A locator removal's Undo: puts the same locator back (its id, name,
 * note and moment). Throws MixingNotFoundError when it was removed too long ago.
 */
export function undeleteLocator(id: number): MixLocator {
  const row = deletedLocators.take(id)
  if (!row) {
    throw new MixingNotFoundError('It was removed too long ago to bring back')
  }
  getDatabase().insert(mixingLocators).values(row).run()
  emitLocatorChange(row)
  return toLocator(row)
}
