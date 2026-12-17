import type { SharedScreen } from './types'
import { readServerSecret, upsertServerSecret } from '../server-secrets'

/**
 * The shared screens' store: a server secret (it holds their publish keys),
 * kept on this PC only, never synced. A revoked one stays until the relay
 * has taken the revoke, so its viewers are cut even if the relay was away.
 */
const STORE_KEY = 'shared_screens'

type Stored = SharedScreen & { revokedAt?: number }

function readAll(): Stored[] {
  const value = readServerSecret(STORE_KEY)
  return value ? (JSON.parse(value) as Stored[]) : []
}

const isStanding = (share: Stored, now: number) =>
  !share.revokedAt && (share.expiresAt === null || share.expiresAt > now)

/** The shared screens that still stand (not revoked, not expired). */
export function readSharedScreens(now = Date.now()): SharedScreen[] {
  return readAll().filter((share) => isStanding(share, now))
}

/** Whether a share stands, or waits for the relay to take its revoke. */
export function isAnythingShared(now = Date.now()): boolean {
  return readAll().some((share) => share.revokedAt || isStanding(share, now))
}

/** Revoked ones the relay hasn't heard of yet. */
export function readRevokedShares(): SharedScreen[] {
  return readAll().filter((share) => share.revokedAt)
}

function writeAll(shares: Stored[]) {
  const now = Date.now()
  // An expired one ends on the relay by itself: nothing to keep it for.
  const kept = shares.filter(
    (share) => share.revokedAt || isStanding(share, now),
  )
  upsertServerSecret(STORE_KEY, JSON.stringify(kept))
}

export function addSharedScreen(share: SharedScreen): void {
  writeAll([...readAll(), share])
}

/** Marks it revoked; false when there is no such standing share. */
export function markRevoked(id: string): SharedScreen | null {
  const all = readAll()
  const share = all.find((one) => one.id === id && isStanding(one, Date.now()))
  if (!share) return null
  writeAll(
    all.map((one) => (one.id === id ? { ...one, revokedAt: Date.now() } : one)),
  )
  return share
}

/** Forgets a revoked share once the relay took the revoke. */
export function forgetRevoked(id: string): void {
  writeAll(readAll().filter((share) => share.id !== id))
}
