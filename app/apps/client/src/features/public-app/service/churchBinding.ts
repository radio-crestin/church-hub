import type { DeviceAccount } from '~/features/browser-server'
import { forgetCloudChat } from '~/features/chat-cloud/service/forgetCloudChat'
import type { DirectLink } from '~/features/direct-link/types'
import { clearStoredUserToken } from '~/service/api-url/userToken'
import {
  CHURCH_BINDINGS_KEY,
  SINGLE_CHURCH_BINDING_KEY,
} from './churchBindingKey'

/**
 * What binds this browser or phone to one church server (T-168): saved when
 * it joins with the link, kept in local storage only. A browser may keep
 * several, one per church, one of them active (the one it opens).
 */
export interface ChurchBinding {
  /** The cloud sync service the device writes through. */
  serviceUrl: string
  churchId: string
  /** The device token, bound to one of the church's accounts. */
  token: string
  /** The church's secret read path in the bucket (it moves on a revoke). */
  readUrl: string
  /** The church computer's remote access room, when it had that on. */
  pcSignalId: string | null
  /** The signaling relay of that room, where WebRTC is set up (T-174). */
  relayUrl: string
  /**
   * How to call that computer on its own network, and its certificate, once
   * it said so: no other computer is taken for it (features/direct-link).
   */
  link?: DirectLink
  /** The church's name, as its owner set it (or as it was opened by). */
  churchName?: string
  /** Its page's address (`/<slug>`), the app's too (`/<slug>/…`); none until named. */
  slug?: string | null
  /** This device on the sync service, and its user (T-175; absent before). */
  deviceId?: string
  userId?: string
  /**
   * The device's user and role as the service last named them: a first
   * start signs in with them while the library syncs behind its pages.
   */
  account?: DeviceAccount | null
  /**
   * This browser founded the church: its first start sends the library a
   * new PC starts with. Cleared once it started (never sent twice).
   */
  founded?: boolean
  /**
   * Unix ms the sync service last confirmed the read path and the device
   * (joining): the one start right after needn't ask again (takeFreshBinding).
   */
  verifiedAt?: number
}

/** Notes how the church's computer is called on its own network now. */
export function noteDirectLink(churchId: string, link: DirectLink): void {
  const kept = listChurchBindings().find((one) => one.churchId === churchId)
  if (kept) saveChurchBinding({ ...kept, link })
}

/** How long a join's answer stands for the start that follows it. */
const FRESH_MS = 60_000

/**
 * The binding joined a moment ago, for the start that follows the join:
 * the service's answer stands for that start only (a later one, e.g. the
 * reload after the church revoked the device, asks again). Null when it
 * wasn't just joined.
 */
export function takeFreshBinding(binding: ChurchBinding): ChurchBinding | null {
  const { verifiedAt } = binding
  if (verifiedAt === undefined) return null
  const fresh = { ...binding, verifiedAt: undefined }
  saveChurchBinding(fresh)
  return Date.now() - verifiedAt < FRESH_MS ? fresh : null
}

const STORAGE_KEY = CHURCH_BINDINGS_KEY
const ACTIVE_KEY = 'church-hub-active-church'
/** Before several churches: the one binding. Read once, then moved. */
const SINGLE_KEY = SINGLE_CHURCH_BINDING_KEY
/** Churches this device left: their databases are deleted on the next start. */
const LEFT_KEY = 'church-hub-left-churches'

const read = <T>(key: string, fallback: T): T =>
  JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback

/** Every church this browser keeps (the single binding of old moved in). */
export function listChurchBindings(): ChurchBinding[] {
  const single = localStorage.getItem(SINGLE_KEY)
  if (single) {
    const binding = JSON.parse(single) as ChurchBinding
    localStorage.setItem(STORAGE_KEY, JSON.stringify([binding]))
    localStorage.setItem(ACTIVE_KEY, binding.churchId)
    localStorage.removeItem(SINGLE_KEY)
  }
  // Joined before T-174: the relay was always the sync service.
  return read<ChurchBinding[]>(STORAGE_KEY, []).map((binding) => ({
    ...binding,
    relayUrl: binding.relayUrl ?? binding.serviceUrl,
  }))
}

/** The church this browser opens; null when it has none (a guest). */
export function getChurchBinding(): ChurchBinding | null {
  const bindings = listChurchBindings()
  const active = localStorage.getItem(ACTIVE_KEY)
  return bindings.find((binding) => binding.churchId === active) ?? null
}

/** The kept church at this address (`/<slug>/…`), if any. */
export const bindingOfSlug = (slug: string) =>
  listChurchBindings().find((binding) => binding.slug === slug) ?? null

/**
 * Keeps a church's binding (a new one, or what changed in it). Joined as
 * someone else, the one before leaves nothing of the chat to be sent as them.
 */
export function saveChurchBinding(binding: ChurchBinding) {
  const bindings = listChurchBindings()
  const others = bindings.filter((kept) => kept.churchId !== binding.churchId)
  const before = bindings.find((kept) => kept.churchId === binding.churchId)
  if (before?.userId && before.userId !== binding.userId) {
    forgetCloudChat(binding.churchId)
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...others, binding]))
  // Joined again: its address opens the church, not the removal notice.
  keepRemovedChurches(otherRemovedChurches(binding.churchId))
}

/**
 * A church founded here sent its first library up: its next start is a
 * member's like any other. The binding as kept now (a check with the
 * service may have refreshed it since the start).
 */
export function markFoundingSent(churchId: string) {
  const kept = listChurchBindings().find(
    (binding) => binding.churchId === churchId,
  )
  if (kept?.founded) saveChurchBinding({ ...kept, founded: undefined })
}

/**
 * Makes a kept church the one this browser opens. Its user signs in
 * again on its own server (the stored token was the other church's).
 */
export function activateChurch(churchId: string) {
  if (localStorage.getItem(ACTIVE_KEY) === churchId) return
  localStorage.setItem(ACTIVE_KEY, churchId)
  clearStoredUserToken()
}

/**
 * Forgets a church (left, or the device revoked), the PC session its
 * device token gave (T-174) and its chat messages not sent yet; its
 * database and chat keys here go on the next start (forgetLeftChurches,
 * T-175). The active one hands over to the next kept.
 */
export function forgetChurchBinding(churchId: string) {
  forgetCloudChat(churchId)
  const kept = listChurchBindings().filter(
    (binding) => binding.churchId !== churchId,
  )
  // None left: no key at all, so the landing page sees no church.
  if (kept.length === 0) localStorage.removeItem(STORAGE_KEY)
  else localStorage.setItem(STORAGE_KEY, JSON.stringify(kept))
  localStorage.setItem(
    LEFT_KEY,
    JSON.stringify([...getLeftChurchIds(), churchId]),
  )
  if (localStorage.getItem(ACTIVE_KEY) !== churchId) return
  // The next church kept here opens instead, or none (a guest's app).
  const [next] = kept
  if (next) localStorage.setItem(ACTIVE_KEY, next.churchId)
  else localStorage.removeItem(ACTIVE_KEY)
  clearStoredUserToken()
}

/** Churches that removed this device, with their address, until it joins again. */
const REMOVED_CHURCHES_KEY = 'church-hub-removed-churches'

interface RemovedChurch {
  churchId: string
  slug: string
}

const otherRemovedChurches = (churchId: string) =>
  read<RemovedChurch[]>(REMOVED_CHURCHES_KEY, []).filter(
    (church) => church.churchId !== churchId,
  )

function keepRemovedChurches(churches: RemovedChurch[]) {
  if (churches.length === 0) localStorage.removeItem(REMOVED_CHURCHES_KEY)
  else localStorage.setItem(REMOVED_CHURCHES_KEY, JSON.stringify(churches))
}

/**
 * Forgets a church that removed this device (forgetChurchBinding), and
 * keeps its address: the app there says so (churchRemovedAt) until the
 * device joins it again, never the church's page nor a way to sign in.
 */
export function forgetRemovedChurch(churchId: string) {
  const slug = listChurchBindings().find(
    (binding) => binding.churchId === churchId,
  )?.slug
  forgetChurchBinding(churchId)
  if (!slug) return
  keepRemovedChurches([...otherRemovedChurches(churchId), { churchId, slug }])
}

/** Whether the church at this address (`/<slug>/…`) removed this device. */
export const churchRemovedAt = (slug: string) =>
  read<RemovedChurch[]>(REMOVED_CHURCHES_KEY, []).some(
    (church) => church.slug === slug,
  )

const REMOVED_KEY = 'church-hub-church-removed'

/**
 * A church removed this device while the app ran (it started before the
 * service was asked): its binding forgotten, the next start says so
 * (takeChurchRemoved).
 */
export function noteChurchRemoved() {
  localStorage.setItem(REMOVED_KEY, '1')
}

/** Whether a removal waits to be said (noteChurchRemoved), without taking it. */
export const churchRemovedNoted = () =>
  localStorage.getItem(REMOVED_KEY) !== null

/** True once after noteChurchRemoved: the start shows the notice. */
export function takeChurchRemoved(): boolean {
  const removed = localStorage.getItem(REMOVED_KEY) !== null
  localStorage.removeItem(REMOVED_KEY)
  return removed
}

/** The churches this device left and still keeps a database of. */
export function getLeftChurchIds(): string[] {
  const old = localStorage.getItem('church-hub-left-church')
  if (old) {
    localStorage.removeItem('church-hub-left-church')
    localStorage.setItem(LEFT_KEY, JSON.stringify([old]))
  }
  return read<string[]>(LEFT_KEY, [])
}

/** A left church whose database is gone. */
export function clearLeftChurchId(churchId: string) {
  localStorage.setItem(
    LEFT_KEY,
    JSON.stringify(getLeftChurchIds().filter((id) => id !== churchId)),
  )
}
