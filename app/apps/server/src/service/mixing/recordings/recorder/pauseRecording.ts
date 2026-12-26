import { activeRecordings, countFrames } from './activeRecordings'
import { closePauseNote } from './closePauseNote'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import { emitMixingEvent } from '../../mixingEvents'
import { getRecording } from '../getRecording'
import { runningTimelines } from '../timeline/runningTimelines'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'
import { upsertRecordingNote } from '../upsertRecordingNote'

/**
 * Pauses a recording (nothing is written, the paused time is left out of the tracks, a "Paused" note marks the
 * spot) or resumes it at the end of the same tracks (the note gets how long it was paused).
 */
export async function pauseRecording(
  id: string,
  paused: boolean,
): Promise<Recording> {
  const active = activeRecordings.get(id)
  const recording = getRecording(id)
  if (!active || recording.status !== 'recording') {
    throw new MixingConflictError(`"${recording.name}" is not recording.`)
  }
  if ((active.pausedAt !== null) === paused) return recording
  const { frames } = await audioRequest<{ frames: number }>('record.pause', {
    id,
    paused,
  })
  const now = Date.now()
  countFrames(active, frames, now)
  if (paused) {
    active.pausedAt = now
    upsertRecordingNote({
      id: crypto.randomUUID(),
      recordingId: id,
      text: 'Paused',
      track: null,
      atMs: Math.round((frames / active.sampleRate) * 1000),
      by: 'auto',
      agent: null,
      pausedForMs: null,
      marker: null,
      createdAt: new Date(now).toISOString(),
      editedAt: null,
    })
  } else if (active.pausedAt !== null) {
    closePauseNote(id, now - active.pausedAt)
    active.pausedMs += now - active.pausedAt
    active.pausedAt = null
    runningTimelines.get(id)?.resumed((frames / active.sampleRate) * 1000)
  }
  upsertRecording({
    ...recording,
    durationMs: (frames / active.sampleRate) * 1000,
    pausedAt:
      active.pausedAt === null ? null : new Date(active.pausedAt).toISOString(),
    pausedMs: active.pausedMs,
    updatedAt: new Date(now).toISOString(),
  })
  emitMixingEvent({ type: 'recordings' })
  return getRecording(id)
}
