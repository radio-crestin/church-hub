import { monitorStreams } from './monitorStreams'
import { audioRequest } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * Ends a mix's stream: its encoder stops (unless the audio process ended it
 * already) and every listener is told why and closed.
 */
export function endMonitorStream(
  mixKey: string,
  reason: string | null,
  encoderGone = false,
): void {
  const stream = monitorStreams.get(mixKey)
  if (!stream) return
  monitorStreams.delete(mixKey)
  for (const sink of stream.listeners) {
    if (reason) sink.send(JSON.stringify({ type: 'error', message: reason }))
    sink.close(reason ? 1011 : 1000, reason ?? 'stream ended')
  }
  stream.listeners.clear()
  if (stream.audioId !== null && !encoderGone) {
    audioRequest('monitor.stop', { id: stream.audioId }).catch((error) =>
      mixingLogger.warn('A monitor stream did not stop', {
        mixKey,
        error: String(error),
      }),
    )
  }
  emitMixingEvent({ type: 'monitor' })
}
