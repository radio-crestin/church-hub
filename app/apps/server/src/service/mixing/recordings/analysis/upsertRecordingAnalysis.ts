import { getDatabase } from '../../../../db'
import { mixingRecordingAnalyses as analyses } from '../../../../db/schema/mixing-recordings'

/** Caches a finished recording's analysis under `key` (what was asked: `analysis:0:end:60`, `peaks:400`). */
export function upsertRecordingAnalysis(
  recordingId: string,
  key: string,
  value: unknown,
): void {
  const row = { value, createdAt: new Date() }
  getDatabase()
    .insert(analyses)
    .values({ recordingId, key, ...row })
    .onConflictDoUpdate({
      target: [analyses.recordingId, analyses.key],
      set: row,
    })
    .run()
}
