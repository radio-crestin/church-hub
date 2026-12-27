import { endMonitorStream } from './endMonitorStream'
import { monitorEndOf } from './monitorEndOf'
import { monitorSource } from './monitorSource'
import { monitorStreams } from './monitorStreams'
import type { MonitorSink, MonitorStreamStart } from './types'
import { watchConsoleChange } from './watchConsoleChange'
import { watchMonitorEvents } from './watchMonitorEvents'
import { watchMonitorLost } from './watchMonitorLost'
import { audioRequest } from '../../audio/audioSidecarClient'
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
 * audio process on the USB channels the mix is on now (or on Church Hub's
 * broadcast mix); the rest share it.
 * The listener hears the stream's shape first, then its packets. Refused
 * (an error with its code, then closed) when the mix can't be heard. The
 * sound card is always the console's own (loopAudioDevice): a listener
 * never picks another input of this computer.
 */
export async function joinMonitorStream(
  sink: MonitorSink,
  mixKey: string,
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
  watchMonitorLost()
  watchConsoleChange()
  try {
    const { label, params } = await monitorSource(mixKey)
    const started = await audioRequest<Started>('monitor.start', params)
    if (monitorStreams.get(mixKey) !== stream) {
      // It was ended while it started (the console changed): nobody hears it.
      await audioRequest('monitor.stop', { id: started.id })
      return
    }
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
    mixingLogger.info('Monitor stream started', { mixKey, ...params })
    emitMixingEvent({ type: 'monitor' })
  } catch (error) {
    const end = monitorEndOf(error)
    mixingLogger.warn('Monitor stream refused', { mixKey, ...end })
    if (monitorStreams.get(mixKey) === stream) endMonitorStream(mixKey, end)
  }
}
