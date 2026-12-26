import { endMonitorStream } from './endMonitorStream'
import { monitorChannels } from './monitorChannels'
import { monitorEndOf } from './monitorEndOf'
import { MonitorRefusal } from './monitorRefusal'
import { monitorStreams } from './monitorStreams'
import type { MonitorSink, MonitorStreamStart } from './types'
import { watchMonitorEvents } from './watchMonitorEvents'
import { watchMonitorLost } from './watchMonitorLost'
import { audioRequest } from '../../audio/audioSidecarClient'
import { MixingInputError } from '../../console/mixingErrors'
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
  try {
    const { label, channels } = await monitorChannels(mixKey)
    const card = await loopAudioDevice().catch((error: unknown) => {
      if (!(error instanceof MixingInputError)) throw error
      throw new MonitorRefusal('noAudioDevice', error.message)
    })
    if (Math.max(...channels) > card.device.inputs) {
      throw new MonitorRefusal(
        'channelNotOnCard',
        `${card.device.name} has ${card.device.inputs} inputs; the mix is on USB ${channels.join(', ')}.`,
      )
    }
    const started = await audioRequest<Started>('monitor.start', {
      deviceId: card.device.id,
      channels,
      ...(card.sampleRate && { sampleRate: card.sampleRate }),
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
    const end = monitorEndOf(error)
    mixingLogger.warn('Monitor stream refused', { mixKey, ...end })
    if (monitorStreams.get(mixKey) === stream) endMonitorStream(mixKey, end)
  }
}
