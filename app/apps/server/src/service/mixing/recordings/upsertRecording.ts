import type { Recording } from './types'
import { getDatabase } from '../../../db'
import { mixingRecordings } from '../../../db/schema/mixing-recordings'

const date = (at: string | null) => (at ? new Date(at) : null)

/** Saves a recording, new or changed (its notes have their own rows). */
export function upsertRecording(recording: Recording): void {
  const values = {
    name: recording.name,
    status: recording.status,
    device: recording.device,
    room: recording.room,
    sampleRate: recording.sampleRate,
    bitDepth: recording.bitDepth,
    durationMs: Math.round(recording.durationMs),
    audioInterface: recording.audioInterface,
    audioDeviceId: recording.audioDeviceId,
    tracks: recording.tracks,
    missing: recording.missing,
    routing: recording.routing,
    channelNames: recording.channelNames,
    imported: recording.imported,
    listen: recording.listen,
    error: recording.error,
    startedAt: date(recording.startedAt),
    pausedAt: date(recording.pausedAt),
    pausedMs: Math.round(recording.pausedMs),
    droppedFrames: recording.droppedFrames,
    updatedAt: new Date(recording.updatedAt),
  }
  getDatabase()
    .insert(mixingRecordings)
    .values({
      ...values,
      id: recording.id,
      createdAt: new Date(recording.createdAt),
    })
    .onConflictDoUpdate({ target: mixingRecordings.id, set: values })
    .run()
}
