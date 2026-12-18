/** The first retry comes fast: most gaps are a server restarting. */
const FIRST_DELAY_MS = 500
/** Never longer: a projector must come back soon after the server does. */
const MAX_DELAY_MS = 10_000

/**
 * How long to wait before reconnect attempt `attempt` (0 first): doubling
 * from FIRST_DELAY_MS up to MAX_DELAY_MS, each between half and all of it,
 * so many windows and phones don't all knock at the same moment.
 */
export function reconnectDelay(attempt: number): number {
  const ceiling = Math.min(MAX_DELAY_MS, FIRST_DELAY_MS * 2 ** attempt)
  return Math.round(ceiling * (0.5 + Math.random() * 0.5))
}
