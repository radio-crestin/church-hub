import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingRecordingAnalyses as analyses } from '../../../../db/schema/mixing-recordings'

/** Forgets what was read from a recording's audio: its sound changed. */
export function deleteRecordingAnalyses(recordingId: string): void {
  getDatabase()
    .delete(analyses)
    .where(eq(analyses.recordingId, recordingId))
    .run()
}
