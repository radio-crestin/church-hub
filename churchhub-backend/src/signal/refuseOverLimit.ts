import type { Context } from 'hono'
import type { Bindings } from '../types'
import { withinWriteLimit } from './withinWriteLimit'

/**
 * Null while the caller's address is within the relay's write limit
 * (withinWriteLimit), else the 429 to answer.
 */
export async function refuseOverLimit(
  c: Context<{ Bindings: Bindings }>
): Promise<Response | null> {
  if (await withinWriteLimit(c)) return null
  c.header('Retry-After', '60')
  return c.json({ error: 'Too many requests' }, 429)
}
