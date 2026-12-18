import { type RTCDataChannel, RTCPeerConnection } from 'werift'

import { createAdpcmEncoder } from './imaAdpcm'
import { getStreamRoom, renewStreamLink } from './streamLink'
import { log } from '../../utils/fileLogger'
import { withoutLanCandidates } from '../lan-access'
import { closeIfNeverConnected } from '../signaling/closeIfNeverConnected'
import { ICE_SERVERS, type IceServer } from '../signaling/iceServers'
import { startSignalingRelay } from '../signaling/startSignalingRelay'
import { toWeriftConfig } from '../signaling/toWeriftConfig'

const logger = {
  debug: (msg: string, data?: unknown) =>
    log('translation-stream', 'debug', msg, data),
  info: (msg: string, data?: unknown) =>
    log('translation-stream', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('translation-stream', 'warn', msg, data),
  error: (msg: string, data?: unknown) =>
    log('translation-stream', 'error', msg, data),
}

/**
 * Listeners connected, or connecting, at once: more than a church holds, so
 * a flood of offers through a shared link can't take every socket.
 */
const MAX_LISTENERS = 500
/**
 * A listener's connection that drops often comes back by itself (a Wi-Fi
 * roam, a phone briefly out of signal): it is let go only past this.
 */
const DISCONNECTED_GRACE_MS = 10_000
/**
 * Audio a listener's channel may hold unsent (a few seconds of it): a
 * listener whose link can't keep up misses frames rather than making this
 * computer queue audio without end.
 */
const MAX_BUFFERED_BYTES = 256 * 1024
/** The audio format a listener page asks for in its 'preferences'. */
const ADPCM_FORMAT = 'ima-adpcm'

interface AvailableLanguage {
  targetId: string
  code: string
}

interface Listener {
  pc: RTCPeerConnection
  dc: RTCDataChannel | null
  alive: boolean
  id: string
  /** targetId the listener has selected, or null until selection arrives */
  selectedTargetId: string | null
  /** False for a text-only listener: it gets no audio at all. */
  wantsAudio: boolean
  /**
   * Whether it takes audio as binary IMA ADPCM frames (imaAdpcm.ts); else,
   * as released listener pages do, base64 PCM in JSON.
   */
  takesAdpcm: boolean
}

const listeners = new Map<string, Listener>()
let pingInterval: ReturnType<typeof setInterval> | null = null
let closeRoom: (() => Promise<void>) | null = null
let listenerIdCounter = 0
let availableLanguages: AvailableLanguage[] = []
let listenerCountsCallback: ((counts: Record<string, number>) => void) | null =
  null

export function resetStreamSecret(): string {
  const secret = renewStreamLink()
  for (const [id, listener] of listeners) {
    try {
      if (listener.dc?.readyState === 'open') {
        listener.dc.send(JSON.stringify({ type: 'secret_reset' }))
      }
      listener.pc.close()
    } catch {}
    listeners.delete(id)
  }
  notifyListenerCounts()
  logger.info('Stream secret reset, all listeners disconnected')
  if (closeRoom) void openListenerRoom()
  return secret
}

export function setAvailableLanguages(langs: AvailableLanguage[]): void {
  availableLanguages = langs
  // Notify connected listeners of the (possibly changed) list
  const payload = JSON.stringify({
    type: 'available_languages',
    languages: langs,
  })
  for (const listener of listeners.values()) {
    if (listener.dc?.readyState === 'open') {
      try {
        listener.dc.send(payload)
      } catch {}
    }
  }
}

export function setListenerCountsCallback(
  cb: (counts: Record<string, number>) => void,
): void {
  listenerCountsCallback = cb
}

function notifyListenerCounts(): void {
  if (!listenerCountsCallback) return
  const counts: Record<string, number> = {}
  for (const listener of listeners.values()) {
    if (listener.selectedTargetId) {
      counts[listener.selectedTargetId] =
        (counts[listener.selectedTargetId] || 0) + 1
    }
  }
  listenerCountsCallback(counts)
}

/**
 * Opens (or reopens, after a new link) the listeners' room on the signaling
 * relay and answers each listener's offer.
 */
export async function openListenerRoom(): Promise<void> {
  const close = closeRoom
  closeRoom = null
  await close?.()
  closeRoom = startSignalingRelay({
    ...getStreamRoom(),
    // The church's own relay hands each offer over at once. On the legacy
    // one, which can't hold the request, polling fast cuts up to 2 s off a
    // new listener's first connect.
    pollMs: 500,
    answer: async (offer, iceServers) =>
      (await handleListenerOffer(offer, iceServers)).answer,
  })
}

/** Closes the listeners' room and disconnects every listener. */
export async function closeListenerRoom(): Promise<void> {
  const close = closeRoom
  closeRoom = null
  await close?.()
  for (const [id] of listeners) {
    cleanupListener(id)
  }
}

export async function handleListenerOffer(
  offerSdp: string,
  iceServers: IceServer[] = ICE_SERVERS,
): Promise<{ answer: string; listenerId: string }> {
  if (listeners.size >= MAX_LISTENERS) {
    throw new Error('Too many listeners connected')
  }
  const listenerId = `listener-${++listenerIdCounter}`
  const pc = new RTCPeerConnection({
    ...toWeriftConfig(iceServers),
    bundlePolicy: 'max-bundle',
  })

  const listener: Listener = {
    pc,
    dc: null,
    alive: true,
    id: listenerId,
    selectedTargetId: null,
    wantsAudio: true,
    takesAdpcm: false,
  }
  listeners.set(listenerId, listener)

  pc.onDataChannel.subscribe((dc) => {
    listener.dc = dc
    logger.info('Data channel opened for listener', { listenerId })

    // Send available languages so the listener UI can populate its picker
    try {
      dc.send(
        JSON.stringify({
          type: 'available_languages',
          languages: availableLanguages,
        }),
      )
    } catch {}

    dc.onMessage.subscribe((data) => {
      const text =
        typeof data === 'string' ? data : Buffer.from(data).toString('utf-8')
      try {
        const parsed = JSON.parse(text)
        if (parsed.type === 'pong') {
          listener.alive = true
        } else if (parsed.type === 'select_language') {
          const targetId = String(parsed.targetId || '')
          if (
            !targetId ||
            !availableLanguages.find((l) => l.targetId === targetId)
          ) {
            logger.warn('Listener requested unknown target', {
              listenerId,
              targetId,
            })
            return
          }
          listener.selectedTargetId = targetId
          logger.info('Listener selected language', { listenerId, targetId })
          notifyListenerCounts()
        } else if (parsed.type === 'preferences') {
          listener.wantsAudio = parsed.audio !== false
          listener.takesAdpcm =
            Array.isArray(parsed.audioFormats) &&
            parsed.audioFormats.includes(ADPCM_FORMAT)
        }
      } catch {}
    })

    dc.stateChange.subscribe((state) => {
      if (state === 'closed') {
        logger.info('Data channel closed for listener', { listenerId })
        cleanupListener(listenerId)
      }
    })
  })

  let disconnectedTimer: ReturnType<typeof setTimeout> | undefined
  pc.connectionStateChange.subscribe((state) => {
    logger.debug('Peer connection state', { listenerId, state })
    clearTimeout(disconnectedTimer)
    if (state === 'failed' || state === 'closed') cleanupListener(listenerId)
    if (state === 'disconnected') {
      disconnectedTimer = setTimeout(() => {
        if (pc.connectionState === 'disconnected') cleanupListener(listenerId)
      }, DISCONNECTED_GRACE_MS)
    }
  })
  closeIfNeverConnected(pc)

  await pc.setRemoteDescription({
    type: 'offer',
    sdp: withoutLanCandidates(offerSdp),
  })
  const answer = await pc.createAnswer()
  await pc.setLocalDescription(answer)

  if (pc.iceGatheringState !== 'complete') {
    // 2.5s upper bound — STUN candidates almost always arrive in <500ms;
    // waiting 10s on a stale handshake just blocks the listener from
    // hearing audio. If gathering isn't done by then, ship the partial SDP.
    await pc.iceGatheringStateChange.watch(
      (state) => state === 'complete',
      2500,
    )
  }

  const localDesc = pc.localDescription
  if (!localDesc) {
    throw new Error('Failed to create local description')
  }

  logger.info('WebRTC answer created for listener', { listenerId })
  startKeepalive()

  return {
    answer: localDesc.sdp,
    listenerId,
  }
}

/** One ADPCM encoder for each translation target's audio stream. */
const adpcmEncoders = new Map<string, (pcm: Buffer) => Buffer>()

function adpcmEncoderFor(targetId: string) {
  let encoder = adpcmEncoders.get(targetId)
  if (!encoder) {
    encoder = createAdpcmEncoder()
    adpcmEncoders.set(targetId, encoder)
  }
  return encoder
}

/**
 * Sends a target's translated audio (24 kHz mono PCM16) to the listeners
 * who hear that target. Each form (ADPCM, or JSON for released listener
 * pages) is made once, for all who take it; text-only listeners get none,
 * and one whose channel is behind misses this frame.
 */
export function broadcastAudioForTarget(
  targetId: string,
  pcmBuffer: Buffer,
): void {
  if (listeners.size === 0) return
  let json: string | undefined
  let adpcm: Buffer | undefined
  for (const [id, listener] of listeners) {
    const { dc } = listener
    if (
      listener.selectedTargetId !== targetId ||
      !listener.wantsAudio ||
      dc?.readyState !== 'open' ||
      dc.bufferedAmount > MAX_BUFFERED_BYTES
    ) {
      continue
    }
    try {
      if (listener.takesAdpcm) {
        adpcm ??= adpcmEncoderFor(targetId)(pcmBuffer)
        dc.send(adpcm)
      } else {
        json ??= JSON.stringify({
          type: 'audio',
          targetId,
          data: pcmBuffer.toString('base64'),
        })
        dc.send(json)
      }
    } catch {
      cleanupListener(id)
    }
  }
}

/**
 * Broadcast a translated text snippet (the live transcript of the target
 * language) to every listener currently subscribed to that target. Carries
 * an entry id + action so the listener can replace the in-progress line
 * (action='update') or start a fresh one (action='add').
 */
export function broadcastTextForTarget(
  targetId: string,
  text: string,
  entryId: string,
  action: 'add' | 'update',
): void {
  if (listeners.size === 0 || !text) return
  const message = JSON.stringify({
    type: 'text',
    targetId,
    text,
    entryId,
    action,
  })
  for (const [id, listener] of listeners) {
    if (
      listener.selectedTargetId === targetId &&
      listener.dc?.readyState === 'open'
    ) {
      try {
        listener.dc.send(message)
      } catch {
        cleanupListener(id)
      }
    }
  }
}

export function getListenerCount(): number {
  return listeners.size
}

export function getListenerCountsByTarget(): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const listener of listeners.values()) {
    if (listener.selectedTargetId) {
      counts[listener.selectedTargetId] =
        (counts[listener.selectedTargetId] || 0) + 1
    }
  }
  return counts
}

function cleanupListener(id: string): void {
  const listener = listeners.get(id)
  if (!listener) return
  try {
    listener.pc.close()
  } catch {}
  listeners.delete(id)
  logger.info('Listener cleaned up', { id, remaining: listeners.size })
  notifyListenerCounts()
  if (listeners.size === 0 && pingInterval) {
    clearInterval(pingInterval)
    pingInterval = null
  }
}

function startKeepalive(): void {
  if (pingInterval) return
  pingInterval = setInterval(() => {
    for (const [id, listener] of listeners) {
      if (!listener.alive) {
        logger.debug('Removing dead listener', { id })
        cleanupListener(id)
        continue
      }
      listener.alive = false
      if (listener.dc?.readyState === 'open') {
        try {
          listener.dc.send(JSON.stringify({ type: 'ping' }))
        } catch {
          cleanupListener(id)
        }
      }
    }
    if (listeners.size === 0 && pingInterval) {
      clearInterval(pingInterval)
      pingInterval = null
    }
  }, 15000)
}
