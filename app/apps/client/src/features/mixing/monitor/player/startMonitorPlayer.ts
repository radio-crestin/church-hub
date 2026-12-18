import { OpusDecoder } from 'opus-decoder'

import { createLogger } from '~/utils/logger'
// A file of its own (never inlined as a data: URL, which the desktop app's CSP refuses for scripts).
import workletUrl from './monitor-worklet.js?url&no-inline'
import { monitorSocketUrl } from '../service/monitorSocketUrl'
import type { MonitorStats } from '../types'

const logger = createLogger('mixing:monitor')

/** How much the jitter buffer holds to begin with: Wi-Fi's usual bursts; it grows after a dropout. */
const START_TARGET_MS = 60

interface StreamStart {
  type: 'start'
  label: string
  sampleRate: number
  channels: number
}

export interface MonitorPlayerEvents {
  onPlaying: (start: { label: string; channels: number }) => void
  onStats: (stats: MonitorStats) => void
  /** The stream was refused or stopped; the player has stopped. */
  onError: (message: string) => void
}

export interface MonitorPlayer {
  setVolume: (volume: number) => void
  stop: () => void
}

/**
 * Plays a mix live: its socket's Opus packets decoded here (libopus in
 * WebAssembly) and played through the jitter buffer on the audio thread.
 * Call it from the tap that starts listening: browsers start audio only
 * from a person's gesture.
 */
export function startMonitorPlayer(
  mixKey: string,
  volume: number,
  events: MonitorPlayerEvents,
  audioDevice?: string,
): MonitorPlayer {
  // iOS: play through the silent switch, as music does.
  const session = (navigator as { audioSession?: { type: string } })
    .audioSession
  if (session) session.type = 'playback'
  const context = new AudioContext({
    sampleRate: 48_000,
    latencyHint: 'interactive',
  })
  void context.resume()
  const gain = context.createGain()
  gain.gain.value = volume
  gain.connect(context.destination)
  const url = monitorSocketUrl(mixKey, audioDevice)
  const socket = url ? new WebSocket(url) : null
  let decoder: OpusDecoder | null = null
  let node: AudioWorkletNode | null = null
  let stopped = false
  const early: Uint8Array[] = []

  const stop = () => {
    if (stopped) return
    stopped = true
    socket?.close()
    node?.disconnect()
    decoder?.free()
    void context.close()
  }
  const fail = (message: string) => {
    if (stopped) return
    stop()
    events.onError(message)
  }
  const play = (packet: Uint8Array) => {
    if (!decoder || !node) return void early.push(packet)
    const { channelData, samplesDecoded } = decoder.decodeFrame(packet)
    if (samplesDecoded > 0) node.port.postMessage(channelData)
  }
  const begin = async (start: StreamStart) => {
    await context.audioWorklet.addModule(workletUrl)
    const opus = new OpusDecoder({ channels: start.channels })
    await opus.ready
    if (stopped) return opus.free()
    const player = new AudioWorkletNode(context, 'monitor-player', {
      outputChannelCount: [2],
      processorOptions: {
        channels: start.channels,
        targetMs: START_TARGET_MS,
      },
    })
    player.port.onmessage = (event: MessageEvent<MonitorStats>) =>
      events.onStats(event.data)
    player.connect(gain)
    decoder = opus
    node = player
    for (const packet of early.splice(0)) play(packet)
    events.onPlaying({ label: start.label, channels: start.channels })
  }

  if (!socket) {
    queueMicrotask(() => fail('No server to listen to'))
  } else {
    socket.binaryType = 'arraybuffer'
    socket.onmessage = (event) => {
      if (typeof event.data !== 'string') {
        return play(new Uint8Array(event.data as ArrayBuffer))
      }
      const message = JSON.parse(event.data) as
        | StreamStart
        | { type: 'error'; message: string }
      if (message.type === 'error') return fail(message.message)
      begin(message).catch((error: unknown) => {
        logger.error('Monitor playback could not start', error)
        fail(error instanceof Error ? error.message : String(error))
      })
    }
    socket.onclose = () => fail('The stream stopped')
  }
  return {
    setVolume: (next) =>
      gain.gain.setTargetAtTime(next, context.currentTime, 0.02),
    stop,
  }
}
