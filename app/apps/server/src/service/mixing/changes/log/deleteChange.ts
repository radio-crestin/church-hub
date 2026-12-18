import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'

/** Removes a logged change: a drag that ended where it began changed nothing. */
export function deleteChange(id: number): void {
  getDatabase().delete(mixingChanges).where(eq(mixingChanges.id, id)).run()
}
