import { forgetChurchDatabase } from '~/features/browser-server'
import { deleteDeviceChatKeys } from '~/features/chat-keys/service/deleteDeviceChatKeys'
import { createLogger } from '~/utils/logger'
import {
  type ChurchBinding,
  clearLeftChurchId,
  getChurchBinding,
  getLeftChurchIds,
  listChurchBindings,
  noteChurchRemoved,
  takeChurchRemoved,
  takeFreshBinding,
} from './churchBinding'
import { DeviceRefusedError } from './fetchReadUrl'
import { joinChurch } from './joinChurch'
import { requestedChurch } from './pageChurch'
import { parseJoinLink } from './parseJoinLink'
import { refreshBinding } from './refreshBinding'
import { joinPathSlug } from '../utils/joinPathSlug'

const logger = createLogger('public-app')

export type JoinFailure = 'invalid' | 'refused' | 'offline'

export type ChurchSession =
  | { kind: 'notJoined' }
  | { kind: 'removed' }
  | { kind: 'joinFailed'; reason: JoinFailure }
  | { kind: 'joined'; binding: ChurchBinding }

const BASE = import.meta.env.BASE_URL

/** Drops the link's fragment from the address bar and the history. */
function forgetJoinLink() {
  window.history.replaceState(null, '', BASE)
}

async function openJoinLink(
  hash: string,
  slug: string | null,
): Promise<ChurchSession> {
  const link = parseJoinLink(hash, slug)
  if (!link) {
    forgetJoinLink()
    return { kind: 'joinFailed', reason: 'invalid' }
  }
  try {
    const binding = await joinChurch(link)
    forgetJoinLink()
    return { kind: 'joined', binding }
  } catch (error) {
    if (error instanceof DeviceRefusedError) {
      forgetJoinLink()
      return { kind: 'joinFailed', reason: 'refused' }
    }
    // Kept in the address bar, so "Try again" opens it again.
    logger.warn('Could not reach the sync service to join', error)
    return { kind: 'joinFailed', reason: 'offline' }
  }
}

/**
 * The service's answer about a binding the app already started with (its
 * read path, name and address, its device's user), kept for the next
 * start; a device the church removed is forgotten, and the app starts
 * again saying so.
 */
async function confirmBinding(saved: ChurchBinding): Promise<void> {
  if (await refreshBinding(saved)) return
  noteChurchRemoved()
  window.location.reload()
}

/**
 * The binding a church starts with: one joined a moment ago as it is; one
 * with its device and user at once, checked with the service meanwhile
 * (never on the way: its database answers, its sync finds a moved read
 * path); one bound before it had a device, checked first.
 */
async function startingBinding(
  saved: ChurchBinding,
): Promise<ChurchBinding | null> {
  const fresh = takeFreshBinding(saved)
  if (fresh) return fresh
  if (!saved.deviceId || !saved.userId) return refreshBinding(saved)
  void confirmBinding(saved)
  return saved
}

/**
 * The web app's church, as it starts: joining with the link it was opened
 * with (`/join#…`, or a short one at `/<slug>/join#…`), the church its
 * address names or else the active one, or none (never joined, or
 * removed, here or while the app ran).
 */
export async function openChurchSession(): Promise<ChurchSession> {
  const { pathname, hash } = window.location
  const joinSlug = joinPathSlug(pathname)
  if (joinSlug !== undefined && hash.length > 1) {
    return openJoinLink(hash, joinSlug)
  }
  const saved = requestedChurch() ?? getChurchBinding()
  const removedMeanwhile = takeChurchRemoved()
  const binding = !removedMeanwhile && saved && (await startingBinding(saved))
  await forgetLeftChurches()
  if (binding) return { kind: 'joined', binding }
  return saved || removedMeanwhile ? { kind: 'removed' } : { kind: 'notJoined' }
}

/** Churches this device left or was removed from (and didn't join again): nothing of them stays, its chat keys neither. */
async function forgetLeftChurches() {
  const kept = new Set(listChurchBindings().map((binding) => binding.churchId))
  for (const churchId of getLeftChurchIds()) {
    if (!kept.has(churchId)) {
      await deleteDeviceChatKeys(churchId).catch((error) =>
        logger.warn('Could not delete a left church’s chat keys', error),
      )
    }
    if (kept.has(churchId) || (await forgetChurchDatabase(churchId))) {
      clearLeftChurchId(churchId)
    }
  }
}
