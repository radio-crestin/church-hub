import { activeRecordings } from './activeRecordings'
import { finishRecording } from './finishRecording'
import { startingRecordings } from './startingRecordings'
import { stopFailedText } from './stopFailedText'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { listRecordings } from '../listRecordings'
import type { Recording } from '../types'

/**
 * How long the audio process has to answer a stop: it closes the stream and answers once the tracks read to their
 * end (its own limit is 5 s), the disk sync after; the rest is room for requests queued before it.
 */
const STOP_TIMEOUT_MS = 10_000

/**
 * Stops a recording: the audio process closes its files, and the routing it changed goes back. One still starting
 * is waited for (its start answers its own failure), then stopped. A stop the audio process doesn't answer in time,
 * or fails, still ends the take, as interrupted with why: the routing goes back and the console is free to record.
 */
export async function stopRecording(
  id: string,
  caller: ToolCaller,
): Promise<Recording & { droppedFrames: number }> {
  await Promise.allSettled([startingRecordings.get(id)])
  const recording = listRecordings(id)[0]
  if (!recording) throw new MixingConflictError('Nothing is recording.')
  const active = activeRecordings.get(id)
  if (recording.status !== 'recording' || !active) {
    return { ...recording, droppedFrames: 0 }
  }
  const writer = writerOf(caller, `Recording "${recording.name}" stopped`)
  try {
    const { frames, droppedFrames } = await audioRequest<{
      frames: number
      droppedFrames: number
    }>('record.stop', { id }, STOP_TIMEOUT_MS)
    return { ...(await finishRecording(id, { frames }, writer)), droppedFrames }
  } catch (error) {
    mixingLogger.error(
      'A recording did not stop cleanly: ended as interrupted',
      {
        id,
        error: String(error),
      },
    )
    const ended = await finishRecording(
      id,
      { frames: active.frames, error: stopFailedText(error) },
      writer,
    )
    return { ...ended, droppedFrames: 0 }
  }
}
