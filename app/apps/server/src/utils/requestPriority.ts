import { nextTurn } from './nextTurn'

/**
 * Page requests go before background database work (a sync applying a
 * library, a seed): work done in slices yields between them, and waits
 * while a request is being answered, or was a moment ago. Only the
 * server's own requests are counted (trackRequest); the wait is bounded,
 * so a request that itself waits on that work (a "Sync now") never
 * deadlocks it.
 */

/** The longest a slice waits for requests to finish before it runs anyway. */
const MAX_WAIT_MS = 250

/**
 * How long a slice still waits after a request was answered: a page asks
 * in chains (an answer, then the request it leads to), and a slice run
 * between two of them holds up each one (a page's start, by seconds).
 */
const QUIET_MS = 100

let inFlight = 0
let lastAnswered = Number.NEGATIVE_INFINITY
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
    lastAnswered = performance.now()
    if (inFlight === 0 && idle) {
      idle.resolve()
      idle = null
    }
  }
}

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Ms until the requests have been quiet for QUIET_MS (none left: quiet). */
const untilQuiet = () => lastAnswered + QUIET_MS - performance.now()

/**
 * Lets the requests that arrived meanwhile run first: a macrotask, then
 * as long as one is being answered or was a moment ago (the next of its
 * chain may follow), at most MAX_WAIT_MS.
 */
export async function yieldToRequests(): Promise<void> {
  await nextTurn()
  const deadline = performance.now() + MAX_WAIT_MS
  for (;;) {
    const left = deadline - performance.now()
    if (left <= 0) return
    if (inFlight > 0) await Promise.race([idleSignal(), wait(left)])
    else if (untilQuiet() > 0) await wait(Math.min(untilQuiet(), left))
    else return
  }
}

/** How long a slice of background work runs before it yields. */
const SLICE_MS = 40

/**
 * Runs `each` over `items` in slices of about SLICE_MS, each slice through
 * `slice` (a transaction, say), yielding to requests between slices. Work
 * that fits one slice runs as one, as it would have without slicing.
 */
export async function inSlices<T>(
  items: readonly T[],
  each: (item: T) => void,
  slice: (run: () => void) => void | Promise<void> = (run) => run(),
): Promise<void> {
  let next = 0
  while (next < items.length) {
    if (next > 0) await yieldToRequests()
    await slice(() => {
      const until = performance.now() + SLICE_MS
      do each(items[next++] as T)
      while (next < items.length && performance.now() < until)
    })
  }
}
