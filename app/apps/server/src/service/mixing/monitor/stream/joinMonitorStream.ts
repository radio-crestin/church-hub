import { endMonitorStream } from './endMonitorStream'
import { monitorChannels } from './monitorChannels'
import { monitorStreams } from './monitorStreams'
import type { MonitorSink, MonitorStreamStart } from './types'
import { watchMonitorEvents } from './watchMonitorEvents'
import { audioRequest } from '../../audio/audioSidecarClient'
import { loopAudioDevice } from '../../listen/loopAudioDevice'
import { mixingLogger } from '../../logger'
import { emitMixingEvent } from '../../mixingEvents'

interface Started {
  id: number
  sampleRate: number
  channels: number
  frame: number
}

/**
 * A listener joins a mix's stream. The first one starts its encoder in the
 * audio process on the USB channels the mix is on now; the rest share it.
 * The listener hears the stream's shape first, then its packets. Refused
 * (an error message, then closed) when the mix can't be heard.
 */
export async function joinMonitorStream(
  sink: MonitorSink,
  mixKey: string,
  audioDevice?: string,
): Promise<void> {
  const running = monitorStreams.get(mixKey)
  if (running) {
    running.listeners.add(sink)
    if (running.start) sink.send(JSON.stringify(running.start))
    return
  }
  const stream = {
    mixKey,
    listeners: new Set([sink]),
    audioId: null as number | null,
    start: null as MonitorStreamStart | null,
  }
  monitorStreams.set(mixKey, stream)
  watchMonitorEvents()
  try {
    const { label, channels } = await monitorChannels(mixKey)
    const device = await loopAudioDevice(audioDevice)
    const started = await audioRequest<Started>('monitor.start', {
      deviceId: device.id,
      channels,
    })
    stream.audioId = started.id
    if (stream.listeners.size === 0) {
      // Everyone left while it started.
      endMonitorStream(mixKey, null)
      return
    }
    stream.start = {
      type: 'start',
      mixKey,
      label,
      sampleRate: started.sampleRate,
      channels: started.channels,
      frame: started.frame,
    }
    for (const listener of stream.listeners)
      listener.send(JSON.stringify(stream.start))
    mixingLogger.info('Monitor stream started', { mixKey, channels })
    emitMixingEvent({ type: 'monitor' })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    mixingLogger.warn('Monitor stream refused', { mixKey, error: message })
    if (monitorStreams.get(mixKey) === stream) endMonitorStream(mixKey, message)
  }
}
