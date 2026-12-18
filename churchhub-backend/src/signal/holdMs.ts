import type { Context } from 'hono'
import type { Bindings } from '../types'
import { seenSeconds } from './hostSeen'

/** A host's request for offers is held at most this long. */
export const MAX_HOLD_SECONDS = 25

/**
 * How long to hold the host's request for offers (`?wait=` seconds), in ms:
 * at most MAX_HOLD_SECONDS, and short enough that the host asks again well
 * within its seen time (it is marked seen as it asks); 0 where nothing can
 * wake it (no offer bell: the Worker).
 */
export function holdMs(c: Context<{ Bindings: Bindings }>): number {
  if (!c.env.SIGNAL_OFFER_BELL) return 0
  const asked = Number(c.req.query('wait'))
  if (!Number.isFinite(asked) || asked <= 0) return 0
  const seconds = Math.min(asked, MAX_HOLD_SECONDS, seenSeconds(c.env) / 4)
  return Math.round(seconds * 1000)
}
