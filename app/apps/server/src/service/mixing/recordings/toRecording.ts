import type {
  Recording,
  RecordingDevice,
  RecordingNote,
  RecordingStatus,
  RecordingTrack,
} from './types'
import type { mixingRecordings } from '../../../db/schema/mixing-recordings'

const iso = (at: Date | null) => (at ? at.toISOString() : null)

/** A row as a recording, with its notes. */
export function toRecording(
  row: typeof mixingRecordings.$inferSelect,
  notes: RecordingNote[],
): Recording {
  return {
    id: row.id,
    name: row.name,
    status: row.status as RecordingStatus,
    device: row.device as RecordingDevice,
    room: row.room as Recording['room'],
    sampleRate: row.sampleRate,
    bitDepth: row.bitDepth,
    durationMs: row.durationMs,
    audioInterface: row.audioInterface,
    audioDeviceId: row.audioDeviceId,
    tracks: row.tracks as RecordingTrack[],
    missing: row.missing as Recording['missing'],
    routing: row.routing as Recording['routing'],
    channelNames: row.channelNames as Record<string, string>,
    imported: row.imported as Recording['imported'],
    listen: (row.listen as Recording['listen']) ?? null,
    error: row.error as Recording['error'],
    startedAt: iso(row.startedAt),
    pausedAt: iso(row.pausedAt),
    pausedMs: row.pausedMs,
    droppedFrames: row.droppedFrames,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    notes,
  }
}
