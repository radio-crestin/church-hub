import { clearStoredUserToken } from '~/service/api-url'

/**
 * What binds this browser or phone to one church server (T-168): saved when
 * it joins with the link, kept in local storage only.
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
  /** The church's name, when this browser opened it by name (not by a join link). */
  churchName?: string
  /** This device on the sync service, and its user (T-175; absent before). */
  deviceId?: string
  userId?: string
  /**
   * This browser founded the church: its first start sends the library a
   * new PC starts with. Cleared once it started (never sent twice).
   */
  founded?: boolean
  /**
   * Unix ms the sync service last confirmed the read path and the device
   * (joining): a start right after needn't ask again (isFreshBinding).
   */
  verifiedAt?: number
}

/** How long a join's answer stands for the start that follows it. */
const FRESH_MS = 60_000

/** Joined a moment ago: the service's answer still stands. */
export const isFreshBinding = (binding: ChurchBinding) =>
  binding.verifiedAt !== undefined && Date.now() - binding.verifiedAt < FRESH_MS

const STORAGE_KEY = 'church-hub-church-binding'
/** A church this device left: its database is deleted on the next start. */
const LEFT_KEY = 'church-hub-left-church'

export function getChurchBinding(): ChurchBinding | null {
  const stored = localStorage.getItem(STORAGE_KEY)
  if (!stored) return null
  const binding = JSON.parse(stored) as ChurchBinding
  // Joined before T-174: the relay was always the sync service.
  return { ...binding, relayUrl: binding.relayUrl ?? binding.serviceUrl }
}

export function saveChurchBinding(binding: ChurchBinding) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(binding))
}

/**
 * Forgets the church, and the PC session its device token gave (T-174);
 * its database here goes on the next start (forgetLeftChurch, T-175).
 */
export function clearChurchBinding() {
  const binding = getChurchBinding()
  if (binding) localStorage.setItem(LEFT_KEY, binding.churchId)
  localStorage.removeItem(STORAGE_KEY)
  clearStoredUserToken()
}

/** The church this device left and still keeps a database of, if any. */
export function getLeftChurchId(): string | null {
  return localStorage.getItem(LEFT_KEY)
}

export function clearLeftChurchId() {
  localStorage.removeItem(LEFT_KEY)
}
