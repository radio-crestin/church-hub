import { obsConnection } from '../../../livestream/obs/websocket-client'
import { isStreamEngineRunning } from '../../../livestream/stream-engine/engine/streamEngine'
import { mixingLogger } from '../../logger'

/** OBS's stream and recording now, asked of OBS (its events may not have come yet); its last known state when it doesn't answer. */
async function obsOutputs(): Promise<{
  streaming: boolean
  recording: boolean
}> {
  try {
    const [stream, record] = await Promise.all([
      obsConnection.call<{ outputActive: boolean }>('GetStreamStatus'),
      obsConnection.call<{ outputActive: boolean }>('GetRecordStatus'),
    ])
    return { streaming: stream.outputActive, recording: record.outputActive }
  } catch (error) {
    mixingLogger.warn('OBS did not say whether it is live', {
      error: String(error),
    })
    const known = obsConnection.getStreamingStatus()
    return { streaming: known.isStreaming, recording: known.isRecording }
  }
}

/**
 * Why a service is live now (Church Hub's own stream, OBS streaming or
 * recording), or null when nothing is.
 */
export async function liveServiceReason(): Promise<string | null> {
  if (isStreamEngineRunning()) return 'Church Hub is streaming'
  if (!obsConnection.isConnected()) return null
  const obs = await obsOutputs()
  if (obs.streaming) return 'OBS is live'
  if (obs.recording) return 'OBS is recording'
  return null
}
