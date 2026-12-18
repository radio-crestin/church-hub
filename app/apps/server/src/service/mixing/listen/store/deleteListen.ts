import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingListens } from '../../../../db/schema/mixing'

/** Forgets the console's listen: it ended. */
export function deleteListen(consoleId: string): void {
  getDatabase()
    .delete(mixingListens)
    .where(eq(mixingListens.consoleId, consoleId))
    .run()
}
