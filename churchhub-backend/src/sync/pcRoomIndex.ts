import { hashToken } from './hashToken'
import type { SyncStore } from './state/ChurchState'

/** The room is a secret: its marker is named by its keyed hash. */
const keyOf = async (store: SyncStore, room: string) =>
  `pc-rooms/${await hashToken(room, store.secret)}.json`

/**
 * Keeps which church's PC answers in a room, so a device that knows only
 * the room finds its church (POST /sync/churches/by-room/device). A room
 * the PC left stays the church's: the devices that joined then still name it.
 */
export async function markPcRoom(
  store: SyncStore,
  room: string,
  churchId: string
): Promise<void> {
  await store.states.put(
    await keyOf(store, room),
    new TextEncoder().encode(JSON.stringify({ churchId })),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
}

/**
 * The church whose PC last told the service of that room; null when none
 * did. Only for callers whose token that church then checks.
 */
export async function churchOfPcRoom(
  store: SyncStore,
  room: string
): Promise<string | null> {
  const found = await store.states.get(await keyOf(store, room))
  if (!found) return null
  const { churchId } = JSON.parse(new TextDecoder().decode(found.bytes)) as { churchId: string }
  return churchId
}
