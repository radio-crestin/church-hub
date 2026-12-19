import { activeRecordings } from './activeRecordings'
import { closePauseNote } from './closePauseNote'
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
 * Ends a recording the audio process has stopped: its length from the frames written, done (or interrupted, with
 * why), and the USB routing it changed put back; the console is free again. A restore that fails stays pending, for
 * the banner.
 */
export async function finishRecording(
  id: string,
  end: { frames: number; error?: PlanText },
  writer: MixWriter,
): Promise<Recording> {
  const active = activeRecordings.get(id)
  activeRecordings.delete(id)
  endTimeline(id)
  const recording = getRecording(id)
  const now = Date.now()
  if (active?.pausedAt != null) closePauseNote(id, now - active.pausedAt)
  upsertRecording({
    ...recording,
    status: end.error ? 'interrupted' : 'done',
    error: end.error ?? null,
    durationMs: active
      ? (end.frames / active.sampleRate) * 1000
      : recording.durationMs,
    pausedAt: null,
    updatedAt: new Date(now).toISOString(),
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
  mixingLogger.info('Recording finished', {
    id,
    frames: end.frames,
    error: end.error,
  })
  emitMixingEvent({ type: 'recordings' })
  return getRecording(id)
}
