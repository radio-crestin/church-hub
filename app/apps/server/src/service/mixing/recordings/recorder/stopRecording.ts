import { activeRecordings } from './activeRecordings'
import { finishRecording } from './finishRecording'
import { audioRequest } from '../../audio/audioSidecarClient'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import { getRecording } from '../getRecording'
import type { Recording } from '../types'

/** Stops a recording: the audio process closes its files, and the routing it changed goes back. */
export async function stopRecording(
  id: string,
  caller: ToolCaller,
): Promise<Recording & { droppedFrames: number }> {
  const recording = getRecording(id)
  if (recording.status !== 'recording' || !activeRecordings.has(id)) {
    return { ...recording, droppedFrames: 0 }
  }
  const { frames, droppedFrames } = await audioRequest<{
    frames: number
    droppedFrames: number
  }>('record.stop', { id })
  const stopped = await finishRecording(
    id,
    { frames },
    writerOf(caller, `Recording "${recording.name}" stopped`),
  )
  return { ...stopped, droppedFrames }
}
