import type { Context } from 'hono'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

/**
 * Whether the caller's address is within the relay's write limit
 * (SIGNAL_RATE_LIMITER). Without the binding (tests, a self-hosted relay
 * that sets none) nothing is limited.
 */
export async function withinWriteLimit(
  c: Context<{ Bindings: Bindings }>
): Promise<boolean> {
  const limiter = c.env.SIGNAL_RATE_LIMITER
  if (!limiter) return true
  return (await limiter.limit({ key: `signal:${clientIp(c)}` })).success
}
