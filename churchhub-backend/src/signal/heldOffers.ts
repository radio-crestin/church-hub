import type { Context } from 'hono'
import type { Bindings } from '../types'
import { HOLD_CHECK_MS, MAX_HOLD_SECONDS } from './constants'
import { type PendingOffer, takeOffers } from './takeOffers'

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * The room's pending offers; with `?wait=N`, held up to N seconds
 * (MAX_HOLD_SECONDS at most) until one comes, so the host answers a phone
 * at once instead of on its next poll. Ends early when the host hangs up.
 */
export async function heldOffers(
  c: Context<{ Bindings: Bindings }>,
  secret: string,
): Promise<PendingOffer[]> {
  const until = Date.now() + holdMs(c.req.query('wait'))
  let offers = await takeOffers(c.env, secret)
  while (!offers.length && Date.now() < until && !c.req.raw.signal.aborted) {
    await pause(Math.min(HOLD_CHECK_MS, until - Date.now()))
    offers = await takeOffers(c.env, secret)
  }
  return offers
}

/** `?wait=` in ms, within 0…MAX_HOLD_SECONDS; 0 when absent or not a number. */
export function holdMs(wait: string | undefined) {
  const seconds = Number(wait)
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  return Math.min(seconds, MAX_HOLD_SECONDS) * 1000
}
