import { activeRecordings } from './activeRecordings'
import { closePauseNote } from './closePauseNote'
import { saveInBackground } from '../../../../db/writeTurns'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import type { PlanText } from '../../planText/planText'
import { releaseRouting } from '../../routing/releaseRouting'
import { restoreRouting } from '../../routing/restoreRouting'
import type { MixWriter } from '../../tools/types'
import { getRecording } from '../getRecording'
import { endTimeline } from '../timeline/endTimeline'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

/**
 * Ends a recording the audio process has stopped: its length from the frames written, the frames it lost, done (or
 * interrupted, with why), and the USB routing it changed put back; the console is free again. A restore that fails
 * stays pending, for the banner. Ended once: a stop and the audio process stopping at the same moment keep the first
 * one's outcome.
 */
export async function finishRecording(
  id: string,
  end: { frames: number; droppedFrames: number; error?: PlanText },
  writer: MixWriter,
): Promise<Recording> {
  const active = activeRecordings.get(id)
  if (!active) return getRecording(id)
  activeRecordings.delete(id)
  await endTimeline(id)
  const now = Date.now()
  const error = await saveInBackground(() => {
    const recording = getRecording(id)
    if (active.pausedAt !== null) closePauseNote(id, now - active.pausedAt)
    // Files that couldn't be closed (filesClosed) may have said why first.
    const error = end.error ?? recording.error
    upsertRecording({
      ...recording,
      status: error ? 'interrupted' : 'done',
      error,
      durationMs: (end.frames / active.sampleRate) * 1000,
      pausedAt: null,
      droppedFrames: end.droppedFrames,
      updatedAt: new Date(now).toISOString(),
    })
    return error
  })
  // Also when it changed nothing itself: a monitor released while it recorded handed it what to put back.
  try {
    await restoreRouting(writer, { kind: 'recording', id })
  } catch (error) {
    mixingLogger.warn('The routing a recording changed could not be put back', {
      id,
      error: String(error),
    })
  }
  releaseRouting({ kind: 'recording', id })
  const finished = {
    id,
    frames: end.frames,
    droppedFrames: end.droppedFrames,
    error,
  }
  if (end.droppedFrames > 0) {
    mixingLogger.warn('Recording finished with audio lost', finished)
  } else mixingLogger.info('Recording finished', finished)
  emitMixingEvent({ type: 'recordings' })
  return getRecording(id)
}
