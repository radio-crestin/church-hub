import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'
import { text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { restoreRouting } from '../../routing/restoreRouting'
import type { MixWriter } from '../../tools/types'
import type { Recording } from '../types'
import { upsertRecording } from '../upsertRecording'

/** The sound card never opened: the recording is marked interrupted with why, and its routing goes back. */
export async function failedStart(
  recording: Recording,
  writer: MixWriter,
  error: unknown,
): Promise<void> {
  const why = error instanceof Error ? error.message : String(error)
  mixingLogger.warn('A recording could not start', {
    id: recording.id,
    error: why,
  })
  upsertRecording({
    ...recording,
    status: 'interrupted',
    error: text('recordingError.startFailed', { detail: rawText(why) }),
    updatedAt: new Date().toISOString(),
  })
  // Also when it changed nothing itself: a monitor released meanwhile may have handed it what to put back.
  await restoreRouting(writer, { kind: 'recording', id: recording.id })
  emitMixingEvent({ type: 'recordings' })
}
