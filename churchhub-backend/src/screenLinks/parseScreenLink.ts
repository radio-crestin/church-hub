import { SECRET_PATTERN } from '../signal/constants'
import { isRelayUrl } from '../sync/isRelayUrl'
import type { ScreenLinkRecord } from '../sync/state/ChurchState'
import { SyncError } from '../sync/SyncError'
import { MAX_SCREEN_LINK_LIFE_MS, TOKEN_HASH_PATTERN } from './constants'

const isRoom = (value: unknown): value is string =>
  typeof value === 'string' && SECRET_PATTERN.test(value)

/** A screen link to keep, from its token's hash and a request body (400 when malformed). */
export function parseScreenLink(tokenHash: string, body: unknown): ScreenLinkRecord {
  const { screenId, relayUrl, room, pcRoom, expiresAt } = (body ?? {}) as Record<string, unknown>
  const now = Date.now()
  const valid =
    TOKEN_HASH_PATTERN.test(tokenHash) &&
    Number.isSafeInteger(screenId) &&
    (screenId as number) > 0 &&
    isRelayUrl(relayUrl) &&
    isRoom(room) &&
    (pcRoom === null || isRoom(pcRoom)) &&
    Number.isSafeInteger(expiresAt) &&
    (expiresAt as number) > now &&
    (expiresAt as number) <= now + MAX_SCREEN_LINK_LIFE_MS
  if (!valid) {
    throw new SyncError(
      400,
      'invalid_request',
      'screenId, relayUrl, room, pcRoom (or null) and expiresAt (within 31 days) are required'
    )
  }
  return {
    tokenHash,
    screenId: screenId as number,
    relayUrl: (relayUrl as string).replace(/\/+$/, ''),
    room: room as string,
    pcRoom: pcRoom as string | null,
    expiresAt: expiresAt as number,
  }
}
