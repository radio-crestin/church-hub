import type { RecordingPrefs } from './types'
import { getDatabase } from '../../../../db'
import { mixingRecordingPrefs } from '../../../../db/schema/mixing-recordings'

/** Saves the choice remembered for a console's USB sends. */
export function upsertRecordingPrefs(
  consoleId: string,
  prefs: RecordingPrefs,
): void {
  const values = { prefs, updatedAt: new Date(prefs.decidedAt) }
  getDatabase()
    .insert(mixingRecordingPrefs)
    .values({ ...values, consoleId })
    .onConflictDoUpdate({ target: mixingRecordingPrefs.consoleId, set: values })
    .run()
}
