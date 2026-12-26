/** Work done in one go before other work (input, a slide on the projector) gets its turn. */
const SLICE_MS = 6

/** The end of the current task: a message event, not a timer (which a browser stretches to 4 ms). */
const nextTask = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })

/**
 * Splits long work into short slices: await the returned function between
 * steps; it lets the page go on whenever the current slice is used up.
 */
export function createPacer(): () => Promise<void> | undefined {
  let sliceEnd = performance.now() + SLICE_MS
  return () => {
    if (performance.now() < sliceEnd) return undefined
    return nextTask().then(() => {
      sliceEnd = performance.now() + SLICE_MS
    })
  }
}
