/**
 * The signaling requests a relay answered, counted by route from the line it
 * logs for each one (`GET /signal/:secret/offers 200 3ms`), from `after`
 * characters of its output on.
 */
export function relayRequests(log: string, after = 0): Record<string, number> {
  const counts: Record<string, number> = {}
  const line = /^(GET|POST) (\/signal\/\S*) \d{3} \d+ms$/gm
  for (const [, method, route] of log.slice(after).matchAll(line)) {
    const key = `${method} ${route}`
    counts[key] = (counts[key] ?? 0) + 1
  }
  return counts
}

/** The total of `relayRequests`' counts. */
export const totalOf = (counts: Record<string, number>) =>
  Object.values(counts).reduce((sum, count) => sum + count, 0)
