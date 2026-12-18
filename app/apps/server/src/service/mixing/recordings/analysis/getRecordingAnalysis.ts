import { and, eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingRecordingAnalyses as analyses } from '../../../../db/schema/mixing-recordings'

/** A finished recording's cached analysis under `key`, or null. */
export function getRecordingAnalysis<T>(
  recordingId: string,
  key: string,
): T | null {
  const row = getDatabase()
    .select({ value: analyses.value })
    .from(analyses)
    .where(and(eq(analyses.recordingId, recordingId), eq(analyses.key, key)))
    .get()
  return row ? (row.value as T) : null
}
