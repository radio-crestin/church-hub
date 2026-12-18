import { randomUUID } from 'node:crypto'

import { buildSnapshot, type SharedScreenFrame } from './buildSnapshot'
import { endDirectViewers, sendToDirectViewers } from './directViewers'
import { forgetFrame, setLatestFrame } from './latestFrames'
import { deleteChannel, putBlob, putMediaKey, putSnapshot } from './relayClient'
import { sharedScreenChannel } from './sharedScreenChannel'
import {
  forgetRevoked,
  isAnythingShared,
  readRevokedShares,
  readSharedScreens,
} from './sharedScreenStore'
import { isShareRoomOpen, shareRoomId, syncShareRoom } from './shareRoom'
import { refreshShareQr } from './showShareQr'
import type { SharedScreen } from './types'
import { log } from '../../utils/fileLogger'
import { onDisplayChange, onPresentationStateBroadcast } from '../../websocket'
import { obsConnection } from '../livestream/obs/websocket-client'
import { getPresentationState, shareQrScreenIds } from '../presentation'
import type { PresentationState } from '../presentation/types'

const logger = {
  info: (msg: string, data?: unknown) =>
    log('shared-screens', 'info', msg, data),
  warn: (msg: string, data?: unknown) =>
    log('shared-screens', 'warn', msg, data),
}

/** Sent again this often unchanged: the relay keeps it, viewers know the PC is on. */
const KEEPALIVE_MS = 60_000
/** New blobs up to this much ride in the snapshot: no second trip for viewers. */
const INLINE_MAX_BYTES = 32 * 1024

/** This run of the PC; with `seq`, what orders its snapshots. */
const epoch = randomUUID().slice(0, 8)
let seq = 0

/** The relay forgets blobs after a day: they are sent again before. */
const RESEND_BLOBS_MS = 12 * 60 * 60 * 1000
/** A send the relay didn't take is tried again, waiting longer each time. */
const RETRY_MS = [1000, 2000, 5000, 10_000, 30_000]

interface ChannelState {
  /** Blobs the relay holds for it, since `uploadedSince`. */
  uploaded: Set<string>
  /** Gallery files named to the relay for it (their bucket objects), by hash. */
  named: Set<string>
  uploadedSince: number
  /** The relay's store they are in: a new one lost them. */
  store: string | null
  /** The last state shown, for a share that doesn't follow a hidden screen. */
  lastVisible: PresentationState | null
}

const channels = new Map<string, ChannelState>()

function channelState(channel: string): ChannelState {
  const existing = channels.get(channel)
  if (existing) return existing
  const created: ChannelState = {
    uploaded: new Set(),
    named: new Set(),
    uploadedSince: Date.now(),
    store: null,
    lastVisible: null,
  }
  channels.set(channel, created)
  return created
}

/** What a share shows: a hidden screen as hidden, or its last slide. */
function shownState(
  share: SharedScreen,
  state: ChannelState,
  presentation: PresentationState,
): PresentationState {
  if (!presentation.isHidden) state.lastVisible = presentation
  if (share.followHidden || !presentation.isHidden) return presentation
  return state.lastVisible ?? presentation
}

async function upload(
  share: SharedScreen,
  channel: string,
  state: ChannelState,
  frame: SharedScreenFrame,
  hashes: string[],
) {
  await Promise.all(
    hashes.map(async (hash) => {
      const text = frame.blobs.get(hash) as string
      if (await putBlob(share.publishKey, channel, hash, text)) {
        state.uploaded.add(hash)
      }
    }),
  )
}

/** Names to the relay the gallery files the frame shows that it doesn't know. */
async function nameMedia(
  share: SharedScreen,
  channel: string,
  state: ChannelState,
  frame: SharedScreenFrame,
) {
  await Promise.all(
    [...frame.mediaKeys]
      .filter(([hash]) => !state.named.has(hash))
      .map(async ([hash, key]) => {
        const expiresAt = share.expiresAt
        if (
          await putMediaKey(share.publishKey, channel, hash, key, expiresAt)
        ) {
          state.named.add(hash)
        }
      }),
  )
}

/** Forgets what the relay held: every blob goes again with the next send. */
function resendBlobs(state: ChannelState) {
  state.uploaded.clear()
  state.named.clear()
  state.uploadedSince = Date.now()
}

/**
 * The frame to the relay: the blobs it lacks and that are too large to ride
 * along first, then the snapshot (small new blobs inline, which the relay
 * keeps too) while the others upload. One stream, however many watch: the
 * relay fans it out. False when it should be sent again.
 */
async function publishToRelay(
  share: SharedScreen,
  channel: string,
  state: ChannelState,
  frame: SharedScreenFrame,
): Promise<boolean> {
  if (Date.now() - state.uploadedSince > RESEND_BLOBS_MS) resendBlobs(state)
  const fresh = [...frame.blobs.keys()].filter(
    (hash) => !state.uploaded.has(hash),
  )
  const inline: Record<string, string> = {}
  let inlineBytes = 0
  for (const hash of fresh) {
    const text = frame.blobs.get(hash) as string
    if (!frame.required.has(hash)) continue
    if (inlineBytes + text.length > INLINE_MAX_BYTES) continue
    inline[hash] = text
    inlineBytes += text.length
  }
  const first = fresh.filter(
    (hash) => frame.required.has(hash) && !(hash in inline),
  )
  await Promise.all([
    upload(share, channel, state, frame, first),
    nameMedia(share, channel, state, frame),
  ])
  const snapshot =
    inlineBytes > 0 ? { ...frame.snapshot, inline } : frame.snapshot
  const rest = fresh.filter(
    (hash) => !first.includes(hash) && !(hash in inline),
  )
  const [answer] = await Promise.all([
    putSnapshot(share.publishKey, channel, snapshot),
    upload(share, channel, state, frame, rest),
  ])
  // A relay without live routes (the legacy Worker): direct viewers only.
  if (answer.status === 503) return true
  if (answer.status !== 200 || answer.store === null) {
    logger.warn('The relay refused the snapshot', { status: answer.status })
    return answer.status === 410
  }
  for (const hash of Object.keys(inline)) state.uploaded.add(hash)
  const lost = state.store !== null && state.store !== answer.store
  state.store = answer.store
  if (lost) {
    logger.info('The relay lost its blobs: sending them again')
    resendBlobs(state)
    return publishToRelay(share, channel, state, frame)
  }
  return true
}

/** Sends one share's frame; false when the relay should get it again. */
async function publishShare(
  share: SharedScreen,
  presentation: PresentationState,
  obsScene: string | null,
): Promise<boolean> {
  const channel = sharedScreenChannel(share)
  const state = channelState(channel)
  const frame = await buildSnapshot({
    channel,
    room: shareRoomId(),
    screenId: share.screenId,
    expiresAt: share.expiresAt,
    state: shownState(share, state, presentation),
    obsScene,
    epoch,
    seq,
  })
  if (!frame) return true
  setLatestFrame(channel, frame)
  sendToDirectViewers(channel, frame)
  try {
    return await publishToRelay(share, channel, state, frame)
  } catch (error) {
    logger.warn('The relay is out of reach', { error: String(error) })
    return false
  }
}

/** Shares that ended here (expired) leave their direct viewers and frames. */
function dropEnded(standing: Set<string>) {
  for (const channel of channels.keys()) {
    if (standing.has(channel)) continue
    endDirectViewers(channel, 'expired')
    forgetFrame(channel)
    channels.delete(channel)
  }
}

/** Revokes the relay hasn't taken yet (it was away): tried again each time. */
async function sendRevokes() {
  for (const share of readRevokedShares()) {
    const channel = sharedScreenChannel(share)
    endDirectViewers(channel, 'revoked')
    forgetFrame(channel)
    channels.delete(channel)
    try {
      if (await deleteChannel(share.publishKey, channel))
        forgetRevoked(share.id)
    } catch (error) {
      logger.warn('Revoke not sent to the relay', { error: String(error) })
    }
  }
}

/** Nothing shared, to revoke, to end or shown as a QR code: nothing to do. */
function isIdle(): boolean {
  return (
    !isAnythingShared() &&
    channels.size === 0 &&
    !isShareRoomOpen() &&
    shareQrScreenIds().length === 0
  )
}

let keepalive: ReturnType<typeof setInterval> | undefined

/** Sent again unchanged every KEEPALIVE_MS, only while something is shared. */
function keepAlive(on: boolean) {
  if (on && !keepalive) {
    keepalive = setInterval(publishSharedScreens, KEEPALIVE_MS)
  } else if (!on && keepalive) {
    clearInterval(keepalive)
    keepalive = undefined
  }
}

async function publishAll() {
  if (isIdle()) {
    keepAlive(false)
    return
  }
  await sendRevokes()
  await refreshShareQr()
  const shares = readSharedScreens()
  syncShareRoom(shares.length > 0)
  dropEnded(new Set(shares.map(sharedScreenChannel)))
  keepAlive(shares.length > 0 || readRevokedShares().length > 0)
  if (shares.length === 0) return
  seq += 1
  const presentation = getPresentationState()
  const obsScene = obsConnection.getCurrentScene()
  const sent = await Promise.all(
    shares.map((share) => publishShare(share, presentation, obsScene)),
  )
  retryIfNeeded(sent.every(Boolean))
}

let retries = 0
let retry: ReturnType<typeof setTimeout> | undefined

/** A relay that missed a send (away, restarted) gets it again soon. */
function retryIfNeeded(allSent: boolean) {
  clearTimeout(retry)
  if (allSent) {
    retries = 0
    return
  }
  const wait = RETRY_MS[Math.min(retries++, RETRY_MS.length - 1)]
  retry = setTimeout(publishSharedScreens, wait)
}

let scheduled = false
let running: Promise<void> | null = null
let again = false

/**
 * Sends what every shared screen shows now (after a change): changes made
 * together go as one, and one arriving while a send is under way goes right
 * after it, newest state only.
 */
export function publishSharedScreens(): void {
  if (scheduled) return
  scheduled = true
  setTimeout(() => {
    scheduled = false
    if (running) {
      again = true
      return
    }
    running = publishAll()
      .catch((error) =>
        logger.warn('Shared screens not sent', { error: String(error) }),
      )
      .finally(() => {
        running = null
        if (again) {
          again = false
          publishSharedScreens()
        }
      })
  }, 0)
}

let started = false

/** Follows every change to what screens show, for the shared ones (T-3028). */
export function startSharedScreens(): void {
  if (started) return
  started = true
  onPresentationStateBroadcast(publishSharedScreens)
  onDisplayChange(publishSharedScreens)
  publishSharedScreens()
  logger.info('Shared screens follow the presentation')
}
