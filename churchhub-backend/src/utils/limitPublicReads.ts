import type { Context } from 'hono'
import { SyncError } from '../sync/SyncError'
import type { Bindings } from '../types'
import { clientIp } from './clientIp'

/** 429 past the per-IP budget of public reads (PUBLIC_RATE_LIMITER). */
export async function limitPublicReads(
  c: Context<{ Bindings: Bindings }>
): Promise<void> {
  if (!c.env.PUBLIC_RATE_LIMITER) return
  const { success } = await c.env.PUBLIC_RATE_LIMITER.limit({
    key: `public:${clientIp(c)}`,
  })
  if (!success) throw new SyncError(429, 'rate_limited', 'Too many requests')
}
