import { hashToken } from '../hashToken'
import type { ChurchState, SyncStore } from '../state/ChurchState'

/**
 * Which churches a Google account is a user of, as empty marker objects
 * `sync-members/<hmac(email)>/<churchId>` in the private store, as the
 * owners' are kept (ownerIndex): a listing finds them. The state stays the
 * authority: a marker is only a hint to read it, and a stale one is
 * removed when read (memberChurches).
 */
export async function memberPrefix(
  store: SyncStore,
  email: string
): Promise<string> {
  return `sync-members/${await hashToken(`member-email:${email}`, store.secret)}/`
}

/** Marks every active user's email as one of the church's (idempotent). */
export async function indexMembers(
  store: SyncStore,
  state: ChurchState
): Promise<void> {
  const emails = new Set(
    state.users
      .filter((user) => user.isActive && user.email)
      .map((user) => user.email as string)
  )
  await Promise.all(
    [...emails].map(async (email) =>
      store.states.put(
        `${await memberPrefix(store, email)}${state.id}`,
        new Uint8Array(),
        { contentType: 'application/octet-stream', cacheControl: 'no-store' }
      )
    )
  )
}
