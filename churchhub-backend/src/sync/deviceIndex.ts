import { hashToken } from './hashToken'
import type { ChurchState, SyncStore } from './state/ChurchState'

/** Named by the token's keyed hash, as the church's state keeps it: never the token. */
const keyOf = (tokenHash: string) => `device-churches/${tokenHash}.json`

/**
 * Keeps which church a device's token is of, so a device that knows only its
 * token finds its church (GET /sync/device). The service makes every token
 * itself, so no church can name itself in another's mark.
 */
export async function markDevice(
  store: SyncStore,
  tokenHash: string,
  churchId: string
): Promise<void> {
  await store.states.put(
    keyOf(tokenHash),
    new TextEncoder().encode(JSON.stringify({ churchId })),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
}

/** Marks the devices a church had before they were marked as they are made (addDevice). */
export async function markDevices(
  store: SyncStore,
  { id, devices }: ChurchState
): Promise<void> {
  const joined = devices.filter(
    ({ isServer, admin, revokedAt }) => !isServer && !admin && revokedAt === null
  )
  await Promise.all(joined.map(({ tokenHash }) => markDevice(store, tokenHash, id)))
}

/**
 * The church a device's token is of; null when it is none's. Only for
 * callers whose token that church then checks (it may be revoked).
 */
export async function churchOfToken(
  store: SyncStore,
  token: string
): Promise<string | null> {
  const found = await store.states.get(keyOf(await hashToken(token, store.secret)))
  if (!found) return null
  const { churchId } = JSON.parse(new TextDecoder().decode(found.bytes)) as { churchId: string }
  return churchId
}
