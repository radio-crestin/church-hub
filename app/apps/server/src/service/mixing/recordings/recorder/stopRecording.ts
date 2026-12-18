import { activeRecordings } from './activeRecordings'
import { finishRecording } from './finishRecording'
import { startingRecordings } from './startingRecordings'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingConflictError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { listRecordings } from '../listRecordings'
import type { Recording } from '../types'

/**
 * Stops a recording: the audio process closes its files, and the routing it changed goes back. One still starting
 * is waited for (its start answers its own failure), then stopped.
 */
export async function stopRecording(
  id: string,
  caller: ToolCaller,
): Promise<Recording> {
  await Promise.allSettled([startingRecordings.get(id)])
  const recording = listRecordings(id)[0]
  if (!recording) throw new MixingConflictError('Nothing is recording.')
  if (recording.status !== 'recording' || !activeRecordings.has(id)) {
    return recording
  }
  const { frames, droppedFrames } = await audioRequest<{
    frames: number
    droppedFrames: number
  }>('record.stop', { id })
  return finishRecording(
    id,
    { frames, droppedFrames },
    writerOf(caller, `Recording "${recording.name}" stopped`),
  )
}
