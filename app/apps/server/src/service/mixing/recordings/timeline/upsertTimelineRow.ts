import type { StoredChange, TimelineState } from './types'
import { getDatabase } from '../../../../db'
import { mixingRecordingTimeline } from '../../../../db/schema/mixing-recordings'

export type TimelineRow =
  | { kind: 'state'; data: TimelineState }
  | { kind: 'change'; data: StoredChange }

/** Saves one timeline row, or rewrites it under its id (a change attributed later); returns its id. */
export function upsertTimelineRow(
  recordingId: string,
  atMs: number,
  row: TimelineRow,
  id?: number,
): number {
  const values = {
    recordingId,
    atMs: Math.max(0, Math.round(atMs)),
    kind: row.kind,
    data: row.data,
  }
  return getDatabase()
    .insert(mixingRecordingTimeline)
    .values({ ...values, id })
    .onConflictDoUpdate({ target: mixingRecordingTimeline.id, set: values })
    .returning({ id: mixingRecordingTimeline.id })
    .get().id
}
