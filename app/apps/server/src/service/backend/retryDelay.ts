/**
 * How long to wait after the `failures`-th failure in a row: `firstMs`, then
 * twice as long each time, at most `maxMs`, give or take a fifth so many
 * computers don't all come back to a recovering backend at the same second.
 */
export function retryDelay(
  failures: number,
  { firstMs, maxMs }: { firstMs: number; maxMs: number },
): number {
  const base = Math.min(maxMs, firstMs * 2 ** Math.max(0, failures - 1))
  const jitter = base * 0.2 * (Math.random() * 2 - 1)
  return Math.round(Math.min(maxMs, base + jitter))
}
