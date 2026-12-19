/** Resolves at `atMs` (epoch ms), or at once when the caller gives up. */
export function untilTime(atMs: number, abort?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, Math.max(0, atMs - Date.now()))
    abort?.addEventListener('abort', done, { once: true })
    function done() {
      clearTimeout(timer)
      abort?.removeEventListener('abort', done)
      resolve()
    }
  })
}
