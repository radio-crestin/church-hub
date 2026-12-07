/**
 * Page requests go before background database work (a sync applying a
 * library, a seed): work done in slices yields between them, and waits
 * while a request is being answered. Only the server's own requests are
 * counted (trackRequest); the wait is bounded, so a request that itself
 * waits on that work (a "Sync now") never deadlocks it.
 */

/** The longest a slice waits for requests to finish before it runs anyway. */
const MAX_WAIT_MS = 250

let inFlight = 0
let idle: { promise: Promise<void>; resolve: () => void } | null = null

function idleSignal() {
  if (!idle) {
    let resolve = () => {}
    const promise = new Promise<void>((done) => {
      resolve = done
    })
    idle = { promise, resolve }
  }
  return idle.promise
}

/** Runs one request, counted as in flight until it is answered. */
export async function trackRequest<T>(answer: () => Promise<T>): Promise<T> {
  inFlight++
  try {
    return await answer()
  } finally {
    inFlight--
    if (inFlight === 0 && idle) {
      idle.resolve()
      idle = null
    }
  }
}

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Lets the requests that arrived meanwhile run first: a macrotask, then
 * as long as one is still being answered (at most MAX_WAIT_MS).
 */
export async function yieldToRequests(): Promise<void> {
  await nextTask()
  if (inFlight === 0) return
  await Promise.race([
    idleSignal(),
    new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS)),
  ])
}

/** How long a slice of background work runs before it yields. */
const SLICE_MS = 120

/**
 * Runs `each` over `items` in slices of about SLICE_MS, each slice through
 * `slice` (a transaction, say), yielding to requests between slices. Work
 * that fits one slice runs as one, as it would have without slicing.
 */
export async function inSlices<T>(
  items: readonly T[],
  each: (item: T) => void,
  slice: (run: () => void) => void = (run) => run(),
): Promise<void> {
  let next = 0
  while (next < items.length) {
    if (next > 0) await yieldToRequests()
    slice(() => {
      const until = performance.now() + SLICE_MS
      do each(items[next++] as T)
      while (next < items.length && performance.now() < until)
    })
  }
}
