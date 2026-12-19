import { obsConnection } from '../../../livestream/obs/websocket-client'
import { isStreamEngineRunning } from '../../../livestream/stream-engine/engine/streamEngine'

/** Whether a service is live as Church Hub last heard (its stream, OBS's events): no call to OBS, so cheap to ask often. */
export function serviceLiveNow(): boolean {
  if (isStreamEngineRunning()) return true
  if (!obsConnection.isConnected()) return false
  const known = obsConnection.getStreamingStatus()
  return known.isStreaming || known.isRecording
}
