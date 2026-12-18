import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingRecordingPrefs } from '../../../../db/schema/mixing-recordings'

/** Forgets the choice about a console's USB sends: the next recording asks again. */
export function deleteRecordingPrefs(consoleId: string): void {
  getDatabase()
    .delete(mixingRecordingPrefs)
    .where(eq(mixingRecordingPrefs.consoleId, consoleId))
    .run()
}
