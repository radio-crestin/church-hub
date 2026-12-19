/**
 * Calls `send` once the current turn of the event loop ends, however often it
 * is poked in that turn: the banks a console sends together (an X Air's levels
 * and gain reduction) leave as one frame, and none waits on a timer. A 50 ms
 * throttle here added up to 50 ms to every frame and, beating against the
 * console's own 50 ms clock, dropped some of its 20 a second (T-298).
 */
export function endOfTurn(send: () => void) {
  let queued = false
  let stopped = false
  return {
    poke(): void {
      if (queued || stopped) return
      queued = true
      setImmediate(() => {
        queued = false
        if (!stopped) send()
      })
    },
    stop(): void {
      stopped = true
    },
  }
}
