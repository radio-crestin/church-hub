/**
 * How long to wait before attempt `n` (0 first): doubling from `firstMs` up
 * to `maxMs`, ±25% so a congregation's phones don't all retry together.
 */
export function backoff(n: number, firstMs: number, maxMs: number): number {
  const base = Math.min(maxMs, firstMs * 2 ** n)
  return base * (0.75 + Math.random() * 0.5)
}

/**
 * A wait that `wake` ends early: the network came back, the page was shown
 * again. Returns the wait and its waker.
 */
export function wakeableSleep() {
  let wake = () => {}
  const sleep = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms)
      wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })
  return { sleep, wake: () => wake() }
}
