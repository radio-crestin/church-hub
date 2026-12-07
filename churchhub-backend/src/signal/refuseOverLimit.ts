import type { Context } from 'hono'
import type { Bindings } from '../types'
import { clientIp } from '../utils/clientIp'

/**
 * Null while the caller's address is within the relay's write limit
 * (SIGNAL_RATE_LIMITER), else the 429 to answer. Without the binding
 * (tests, a self-hosted relay that sets none) nothing is limited.
 */
export async function refuseOverLimit(
  c: Context<{ Bindings: Bindings }>
): Promise<Response | null> {
  const limiter = c.env.SIGNAL_RATE_LIMITER
  if (!limiter) return null
  const { success } = await limiter.limit({ key: `signal:${clientIp(c)}` })
  if (success) return null
  c.header('Retry-After', '60')
  return c.json({ error: 'Too many requests' }, 429)
}
