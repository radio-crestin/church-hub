import { OpusDecoder } from 'opus-decoder'

import { createLogger } from '~/utils/logger'
// A file of its own (never inlined as a data: URL, which the desktop app's CSP refuses for scripts).
import workletUrl from './monitor-worklet.js?url&no-inline'
import { MixingRequestError } from '../../service/MixingRequestError'
import {
  type BinarySocket,
  openBinarySocket,
} from '../../service/openBinarySocket'
import { fetchMonitor } from '../service/fetchMonitor'
import { monitorSocketUrl } from '../service/monitorSocketUrl'
import type { MonitorStats } from '../types'

const logger = createLogger('mixing:monitor')

/** How much the jitter buffer holds to begin with: Wi-Fi's usual bursts; it grows after a dropout. */
const START_TARGET_MS = 60
/** Reconnects wait 0.5 s, then twice as long each time, up to 8 s; after 8 in a row (about 40 s) it stops. */
const RETRY_FIRST_MS = 500
const RETRY_MOST_MS = 8000
const RETRY_MOST_TRIES = 8
/** Packets held while the decoder loads (1 s of the server's 10 ms frames); later ones are dropped. */
const EARLY_MOST = 100
/** The server's codes that may clear by themselves (the audio process or the USB device coming back); any other ends it. */
const RETRY_CODES = new Set(['audioProcess', 'usbLost', 'noAudioDevice'])

interface StreamStart {
  type: 'start'
  label: string
  sampleRate: number
  channels: number
}

/** `message` is the server's English, for the log only. */
interface StreamError {
  type: 'error'
  code?: string
  message: string
}

interface WorkletStats extends Omit<MonitorStats, 'delayMs'> {
  bufferMs: number
}

export interface MonitorPlayerEvents {
  onPlaying: (start: { label: string; channels: number }) => void
  /** The stream dropped and is coming back by itself; `code`: the server's reason, when it gave one. */
  onReconnecting: (code?: string) => void
  /** False: the device suspended the audio (a call, the lock screen); `resume()` from a tap. */
  onRunning: (running: boolean) => void
  onStats: (stats: MonitorStats) => void
  /** It stopped for good, `code` says why (`monitor.player.<code>`). */
  onError: (code: string) => void
}

export interface MonitorPlayer {
  setVolume: (volume: number) => void
  /** Resumes audio the device suspended: call it from a tap. */
  resume: () => void
  stop: () => void
}

/**
 * Plays a mix live: its socket's Opus packets decoded here (libopus in
 * WebAssembly) and played through the jitter buffer on the audio thread.
 * Call it from the tap that starts listening: browsers start audio only
 * from a person's gesture. A dropped stream reconnects with the same
 * (unlocked) audio context until `stop()` or a refusal retrying won't
 * change; while the device suspends the audio, packets are dropped.
 */
export function startMonitorPlayer(
  mixKey: string,
  volume: number,
  events: MonitorPlayerEvents,
): MonitorPlayer {
  const url = monitorSocketUrl(mixKey)
  if (!url) {
    queueMicrotask(() => events.onError('noServer'))
    return {
      setVolume: () => undefined,
      resume: () => undefined,
      stop: () => undefined,
    }
  }
  // iOS: play through the silent switch, as music does.
  const session = (navigator as { audioSession?: { type: string } })
    .audioSession
  if (session) session.type = 'playback'
  const context = new AudioContext({
    sampleRate: 48_000,
    latencyHint: 'interactive',
  })
  const gain = context.createGain()
  gain.gain.value = volume
  gain.connect(context.destination)
  let socket: BinarySocket | null = null
  let decoder: OpusDecoder | null = null
  let node: AudioWorkletNode | null = null
  let channels = 0
  let workletLoaded: Promise<void> | null = null
  let starting = Promise.resolve()
  let retry: ReturnType<typeof setTimeout> | null = null
  let retryMs = RETRY_FIRST_MS
  let tries = 0
  let stopped = false
  const early: Uint8Array[] = []

  const running = () => context.state === 'running'
  const resume = () => {
    if (stopped) return
    context
      .resume()
      .catch((error: unknown) => logger.debug('Audio not resumed', error))
  }
  const onVisibility = () => {
    if (document.visibilityState === 'visible') resume()
  }

  const stop = () => {
    if (stopped) return
    stopped = true
    if (retry) clearTimeout(retry)
    document.removeEventListener('visibilitychange', onVisibility)
    context.onstatechange = null
    socket?.close()
    if (node) node.port.onmessage = null
    node?.disconnect()
    decoder?.free()
    void context.close()
  }
  const fail = (code: string) => {
    if (stopped) return
    stop()
    events.onError(code)
  }

  const play = (packet: Uint8Array) => {
    // Suspended: it is live, so nothing is kept for later.
    if (!running()) return
    if (!decoder || !node) {
      if (early.length < EARLY_MOST) early.push(packet)
      return
    }
    const { channelData, samplesDecoded } = decoder.decodeFrame(packet)
    if (samplesDecoded === 0) return
    // Each channel is its own copy (not the decoder's memory): moved, not copied, to the audio thread.
    node.port.postMessage(channelData, [
      ...new Set(channelData.map((channel) => channel.buffer)),
    ])
  }
  const report = ({ data }: MessageEvent<WorkletStats>) => {
    const { bufferMs, ...rest } = data
    const outputMs = (context.outputLatency + context.baseLatency) * 1000
    events.onStats({
      ...rest,
      delayMs: Math.round(
        bufferMs + (Number.isFinite(outputMs) ? outputMs : 0),
      ),
    })
  }
  /** The decoder and the worklet for `count` channels (the worklet's module loads once). */
  const setUp = async (count: number) => {
    node?.disconnect()
    decoder?.free()
    node = null
    decoder = null
    workletLoaded ??= context.audioWorklet.addModule(workletUrl)
    await workletLoaded
    const opus = new OpusDecoder({ channels: count })
    await opus.ready
    if (stopped) return opus.free()
    const player = new AudioWorkletNode(context, 'monitor-player', {
      outputChannelCount: [2],
      processorOptions: { channels: count, targetMs: START_TARGET_MS },
    })
    player.port.onmessage = report
    player.connect(gain)
    decoder = opus
    node = player
    channels = count
  }
  const begin = async (start: StreamStart) => {
    if (start.channels === channels && node) node.port.postMessage('reset')
    else await setUp(start.channels)
    if (stopped) return
    retryMs = RETRY_FIRST_MS
    tries = 0
    for (const packet of early.splice(0)) play(packet)
    events.onPlaying({ label: start.label, channels: start.channels })
  }

  /**
   * The stream dropped: back in a while, unless the server's `code` won't
   * change by retrying, or it hasn't come back after `RETRY_MOST_TRIES`
   * (the screen stays on while it tries).
   */
  const dropped = (code?: string) => {
    if (stopped) return
    socket?.close()
    socket = null
    if (code !== undefined && !RETRY_CODES.has(code)) return fail(code)
    tries += 1
    if (tries > RETRY_MOST_TRIES) return fail('stopped')
    early.length = 0
    node?.port.postMessage('reset')
    events.onReconnecting(code)
    retry = setTimeout(connect, retryMs)
    retryMs = Math.min(retryMs * 2, RETRY_MOST_MS)
  }
  /**
   * It never opened: a server that answers refused the socket itself, and
   * so does one that refuses the user (no permission): retrying changes
   * neither. Only a server away is retried.
   */
  const neverOpened = () => {
    fetchMonitor().then(
      () => fail('socketRefused'),
      (error: unknown) =>
        error instanceof MixingRequestError &&
        (error.status === 401 || error.status === 403)
          ? fail('refused')
          : dropped(),
    )
  }
  const onText = (text: string) => {
    const message = JSON.parse(text) as StreamStart | StreamError
    if (message.type === 'error') {
      logger.info('Monitor stream ended', message)
      return dropped(message.code ?? 'stopped')
    }
    starting = starting
      .then(() => begin(message))
      .catch((error: unknown) => {
        logger.error('Monitor playback could not start', error)
        fail('cantPlay')
      })
  }
  const connect = () => {
    retry = null
    let opened = false
    socket = openBinarySocket(url, {
      onOpen: () => {
        opened = true
      },
      onText,
      onBytes: play,
      onClose: () => (opened ? dropped() : neverOpened()),
    })
  }

  context.onstatechange = () => {
    if (stopped) return
    // Back from a suspension: what the ring held is stale.
    if (running()) node?.port.postMessage('reset')
    else resume()
    events.onRunning(running())
  }
  document.addEventListener('visibilitychange', onVisibility)
  context
    .resume()
    .catch((error: unknown) => logger.debug('Audio not started', error))
    .finally(() => {
      if (!stopped) events.onRunning(running())
    })
  connect()
  return {
    setVolume: (next) =>
      gain.gain.setTargetAtTime(next, context.currentTime, 0.02),
    resume,
    stop,
  }
}
