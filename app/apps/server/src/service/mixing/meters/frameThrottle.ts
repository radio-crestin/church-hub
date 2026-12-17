/**
 * Sends as soon as something arrives, then at most once every `ms` while more
 * does: a frame never waits a whole period behind the one before it (a
 * trailing timer did, which halved the rate and added up to `ms` of latency).
 */
export function frameThrottle(send: () => void, ms: number) {
  let last = Number.NEGATIVE_INFINITY
  let timer: ReturnType<typeof setTimeout> | null = null
  const fire = () => {
    timer = null
    last = performance.now()
    send()
  }
  return {
    poke(): void {
      if (timer) return
      const wait = last + ms - performance.now()
      if (wait <= 0) fire()
      else timer = setTimeout(fire, wait)
    },
    stop(): void {
      if (timer) clearTimeout(timer)
      timer = null
    },
  }
}
