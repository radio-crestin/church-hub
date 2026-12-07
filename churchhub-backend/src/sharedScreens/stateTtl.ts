/** When a snapshot says its link stops working (epoch ms), or null for never. */
export function readExpiresAt(snapshot: unknown): number | null {
  const value = (snapshot as { expiresAt?: unknown } | null)?.expiresAt
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Seconds to keep a channel's state: `ttl`, or less when its link expires first. */
export function stateTtl(expiresAt: number | null, ttl: number, now = Date.now()): number {
  if (expiresAt === null) return ttl
  // KV refuses an expiry under a minute.
  return Math.max(60, Math.min(ttl, Math.ceil((expiresAt - now) / 1000)))
}
