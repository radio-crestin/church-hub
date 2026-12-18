import { activeRecordings } from './activeRecordings'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { listRecordings } from '../listRecordings'
import { upsertRecording } from '../upsertRecording'

/**
 * The audio process synced and closed a recording's files (`record.finished`), after its stop answered. A take
 * already ended gets its length from the frames on disk (a stop that timed out only had the last count); files that
 * could not be closed mark it interrupted with why, or leave the why for finishRecording when it hasn't ended yet.
 */
export function filesClosed(id: string, frames: number, error: string | null) {
  const recording = listRecordings(id)[0]
  // Deleted meanwhile.
  if (!recording) return
  const running = activeRecordings.has(id)
  if (error) {
    mixingLogger.error("A recording's files could not be closed", {
      id,
      error,
    })
  } else {
    mixingLogger.debug("A recording's files are on disk", { id, frames })
    if (running) return
  }
  upsertRecording({
    ...recording,
    ...(running ? {} : { durationMs: (frames / recording.sampleRate) * 1000 }),
    ...(error
      ? {
          status: running ? recording.status : 'interrupted',
          error: text('recordingError.failed', { detail: rawText(error) }),
        }
      : {}),
    updatedAt: new Date().toISOString(),
  })
  emitMixingEvent({ type: 'recordings' })
}
