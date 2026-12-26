import { eq } from 'drizzle-orm'

import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import {
  mixingRecordingAnalyses,
  mixingRecordingNotes,
  mixingRecordings,
  mixingRecordingTimeline,
} from '../../../db/schema/mixing-recordings'

/** Deletes a recording's row with its notes, analyses and mixer timeline. */
export function deleteRecordingRow(id: string): void {
  const db = getDatabase()
  db.transaction((tx) => {
    tx.delete(mixingRecordingNotes)
      .where(eq(mixingRecordingNotes.recordingId, id))
      .run()
    tx.delete(mixingRecordingAnalyses)
      .where(eq(mixingRecordingAnalyses.recordingId, id))
      .run()
    tx.delete(mixingRecordingTimeline)
      .where(eq(mixingRecordingTimeline.recordingId, id))
      .run()
    // Its markers stay in Changes.
    tx.update(mixingLocators)
      .set({ recordingId: null, recordingAtMs: null })
      .where(eq(mixingLocators.recordingId, id))
      .run()
    tx.delete(mixingRecordings).where(eq(mixingRecordings.id, id)).run()
  })
}
