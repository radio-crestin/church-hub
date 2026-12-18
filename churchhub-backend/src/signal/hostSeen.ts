import type { Context } from 'hono'
import type { Bindings } from '../types'
import { ROOM_TTL } from './constants'
import { isHostedRoom } from './isHostedRoom'
import { forgetMark, markedWithin, rememberMark } from './seenMarks'
import { withinWriteLimit } from './withinWriteLimit'

/**
 * Seconds a room stays open after its host was last heard from: it asks
 * for offers at least every 30 s (a held request, holdMs.ts), or polls
 * every 2 s where the relay can't hold (a hidden browser tab's timers,
 * once a minute).
 */
const DEFAULT_SEEN_SECONDS = 120

const roomKey = (secret: string) => `room:${secret}`
const seenKey = (secret: string) => `seen:${secret}`

/** SIGNAL_HOST_SEEN_SECONDS, for tests; the KV's minimum TTL is 60 s. */
export const seenSeconds = (env: Bindings) =>
  Number(env.SIGNAL_HOST_SEEN_SECONDS) || DEFAULT_SEEN_SECONDS

/** A registered room: `tracksHost` once it was opened by this version. */
interface Room {
  tracksHost?: boolean
}

/** Marks the room's host as there, for its seen time. */
async function markHostSeen(env: Bindings, secret: string) {
  await env.SIGNALING_KV.put(seenKey(secret), '1', {
    expirationTtl: seenSeconds(env),
  })
  rememberMark(secret, Date.now())
}

/** Whether the room is registered (its hour since the last register not over). */
export async function roomRegistered(env: Bindings, secret: string) {
  return (await env.SIGNALING_KV.get(roomKey(secret))) !== null
}

/** Opens the room for the hour (ROOM_TTL), its host seen. */
export async function registerRoom(env: Bindings, secret: string) {
  const room = { createdAt: Date.now(), active: true, tracksHost: true }
  await env.SIGNALING_KV.put(roomKey(secret), JSON.stringify(room), {
    expirationTtl: ROOM_TTL,
  })
  await markHostSeen(env, secret)
}

/** Closes the room: nothing of it or its host stays. */
export async function unregisterRoom(env: Bindings, secret: string) {
  forgetMark(secret)
  await Promise.all([
    env.SIGNALING_KV.delete(roomKey(secret)),
    env.SIGNALING_KV.delete(seenKey(secret)),
  ])
}

/**
 * The host polled for offers: marks it seen, at most once per quarter of
 * the seen time per room and process (so a poll every 2 s costs nothing
 * most times), and only for a registered room: an unknown room id writes
 * nothing. A released app's room counts against the caller's write limit,
 * as its other host writes do (authorizeHost); a hosted room's host never.
 */
export async function markHostPolled(
  c: Context<{ Bindings: Bindings }>,
  secret: string
) {
  const now = Date.now()
  if (markedWithin(secret, now, (seenSeconds(c.env) * 1000) / 4)) return
  if (!isHostedRoom(secret) && !(await withinWriteLimit(c))) return
  if (!(await roomRegistered(c.env, secret))) return
  await markHostSeen(c.env, secret)
}

/**
 * Whether the room is open and its host still there: a host gone without
 * closing it (switched off, offline) leaves it registered for the hour,
 * but stops being seen within SIGNAL_HOST_SEEN_SECONDS. A room opened
 * before hosts were tracked counts as open until its next register (every
 * 30 min), so no live host reads closed as this version comes in.
 */
export async function roomIsOpen(env: Bindings, secret: string) {
  const stored = await env.SIGNALING_KV.get(roomKey(secret))
  if (stored === null) return false
  if (!(JSON.parse(stored) as Room).tracksHost) return true
  return (await env.SIGNALING_KV.get(seenKey(secret))) !== null
}
