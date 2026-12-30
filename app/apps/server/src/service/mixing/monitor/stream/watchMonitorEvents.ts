import { endMonitorStream } from './endMonitorStream'
import { monitorStreams } from './monitorStreams'
import { onAudioEvent } from '../../audio/audioSidecarClient'

/** Queued past this (a second or two of sound), a listener skips packets until it catches up: sound that late is of no use. */
const MAX_BUFFERED = 32 * 1024

let watching = false

/**
 * Relays the audio process's monitor packets to each stream's listeners as
 * binary messages, and ends the streams it stops (a lost device, the
 * process gone). Subscribed once, on the first stream.
 */
export function watchMonitorEvents(): void {
  if (watching) return
  watching = true
  onAudioEvent((event) => {
    if (event.event === 'process.exited') {
      for (const mixKey of [...monitorStreams.keys()]) {
        endMonitorStream(
          mixKey,
          { code: 'audioProcess', message: 'The audio process stopped.' },
          true,
        )
      }
      return
    }
    if (event.event !== 'monitor.packet' && event.event !== 'monitor.ended')
      return
    const stream = [...monitorStreams.values()].find(
      (s) => s.audioId === event.id,
    )
    if (!stream) return
    if (event.event === 'monitor.ended') {
      if (event.reason === 'sourceStopped') {
        endMonitorStream(
          stream.mixKey,
          { code: 'mixOff', message: 'The broadcast mix stopped.' },
          true,
        )
        return
      }
      // streamLost: the device went, and its monitor with it. encoderFailed: the monitor's tap is still there to stop.
      const lost = event.reason !== 'encoderFailed'
      endMonitorStream(
        stream.mixKey,
        lost
          ? { code: 'usbLost', message: "The console's USB audio was lost." }
          : { code: 'audioProcess', message: "The monitor's encoder failed." },
        lost,
      )
      return
    }
    const packet = Buffer.from(String(event.data), 'base64')
    for (const sink of stream.listeners) {
      if (sink.bufferedAmount() > MAX_BUFFERED) continue
      sink.send(packet)
    }
  })
}
