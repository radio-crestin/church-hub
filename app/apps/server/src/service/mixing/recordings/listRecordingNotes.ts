import { eq, inArray } from 'drizzle-orm'

import { listRecordingMarkers } from './listRecordingMarkers'
import { toRecordingNote } from './toRecordingNote'
import type { RecordingNote } from './types'
import { getDatabase } from '../../../db'
import { mixingRecordingNotes as notes } from '../../../db/schema/mixing-recordings'

/** The notes of the given recordings by recording, with the markers put while they ran: the whole-take ones first, then by time, then as written. */
export function listRecordingNotes(
  recordingIds: string[],
): Map<string, RecordingNote[]> {
  const byRecording = new Map<string, RecordingNote[]>(
    recordingIds.map((id) => [id, []]),
  )
  if (recordingIds.length === 0) return byRecording
  const rows = getDatabase()
    .select()
    .from(notes)
    .where(
      recordingIds.length === 1
        ? eq(notes.recordingId, recordingIds[0] as string)
        : inArray(notes.recordingId, recordingIds),
    )
    .all()
    .map(toRecordingNote)
    .concat(listRecordingMarkers(recordingIds))
    .sort(
      (a, b) =>
        (a.atMs ?? -1) - (b.atMs ?? -1) ||
        a.createdAt.localeCompare(b.createdAt),
    )
  for (const note of rows) byRecording.get(note.recordingId)?.push(note)
  return byRecording
}
