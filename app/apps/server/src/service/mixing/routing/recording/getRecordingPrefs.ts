import { eq } from 'drizzle-orm'

import type { RecordingPrefs } from './types'
import { getDatabase } from '../../../../db'
import { mixingRecordingPrefs } from '../../../../db/schema/mixing-recordings'

/** The choice remembered for a console's USB sends, or null when none was made. */
export function getRecordingPrefs(consoleId: string): RecordingPrefs | null {
  const row = getDatabase()
    .select()
    .from(mixingRecordingPrefs)
    .where(eq(mixingRecordingPrefs.consoleId, consoleId))
    .get()
  return row ? (row.prefs as RecordingPrefs) : null
}
