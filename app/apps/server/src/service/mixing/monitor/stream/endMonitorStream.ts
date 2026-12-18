import { monitorStreams } from './monitorStreams'
import type { MonitorEnd } from './types'
import { audioRequest } from '../../audio/audioSidecarClient'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

/**
 * Ends a mix's stream: its encoder stops (unless the audio process ended it
 * already) and every listener is told why (`end`; none when the last
 * listener left) and closed.
 */
export function endMonitorStream(
  mixKey: string,
  end: MonitorEnd | null,
  encoderGone = false,
): void {
  const stream = monitorStreams.get(mixKey)
  if (!stream) return
  monitorStreams.delete(mixKey)
  for (const sink of stream.listeners) {
    if (end) sink.send(JSON.stringify({ type: 'error', ...end }))
    sink.close(end ? 1011 : 1000, end?.code ?? 'stream ended')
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
