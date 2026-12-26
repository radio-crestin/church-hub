import type { Context } from 'hono'
import type { Bindings } from '../types'

/**
 * Null while `key` is within the limit (the shared screens' unless another
 * is given), else the 429 to answer. Without the binding nothing is limited.
 */
export async function refuseOverLimit(
  c: Context<{ Bindings: Bindings }>,
  key: string,
  limiter = c.env.SHARED_SCREENS_RATE_LIMITER
): Promise<Response | null> {
  if (!limiter) return null
  const { success } = await limiter.limit({ key })
  if (success) return null
  c.header('Retry-After', '60')
  return c.json({ error: 'Too many requests' }, 429)
}
