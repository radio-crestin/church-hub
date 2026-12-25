/**
 * Who writes to the database now: one heavy job at a time (its own process,
 * service/heavy-work), and the app's own saves between two of its writes. A
 * save asked for while a heavy job writes waits here, not in SQLite, which
 * would hold the server's only thread: slides go on meanwhile.
 */

/** The longest a heavy job waits for saves under way before it writes. */
const MAX_WAIT_MS = 250

let writing: Promise<void> | null = null
let turns: Promise<void> = Promise.resolve()
const saves = new Set<Promise<void>>()

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

function signal() {
  let done = () => {}
  const promise = new Promise<void>((resolve) => {
    done = resolve
  })
  return { promise, done }
}

/**
 * Waits for a heavy job's turn to write: after the jobs that asked before,
 * and the app's saves under way. The function it returns ends the turn.
 */
export async function takeWriteTurn(): Promise<() => void> {
  const before = turns
  const turn = signal()
  turns = before.then(() => turn.promise)
  await before
  // The saves that waited for the job before begin first.
  await wait(0)
  if (saves.size > 0)
    await Promise.race([Promise.all(saves), wait(MAX_WAIT_MS)])
  writing = turn.promise
  return () => {
    if (writing === turn.promise) writing = null
    turn.done()
  }
}

/** Runs a request that may save something, never while a heavy job writes. */
export async function saveInTurn<T>(answer: () => T | Promise<T>): Promise<T> {
  while (writing) await writing
  const save = signal()
  saves.add(save.promise)
  const end = () => {
    saves.delete(save.promise)
    save.done()
  }
  // A long request (one that waits for a heavy job, say) isn't waited for.
  const timer = setTimeout(end, MAX_WAIT_MS)
  try {
    return await answer()
  } finally {
    clearTimeout(timer)
    end()
  }
}

type SaveInTurn = <T>(write: () => T) => Promise<T>

let turnsElsewhere: SaveInTurn | null = null

/** In a heavy job's process: its turns are the server's to give (HeavyWork.write). */
export function saveThrough(save: SaveInTurn): void {
  turnsElsewhere = save
}

let lastInBackground: Promise<unknown> = Promise.resolve()

/**
 * Saves something from the background (a timer, a device's message, a sync), in the order asked and never while a heavy job writes: written
 * right away, it would hold the server, and the slides, until the job is
 * done. For what must be read back at once, or only its last value counts,
 * keep it in memory and use writeSoon.
 */
export function saveInBackground<T>(write: () => T): Promise<T> {
  if (turnsElsewhere) return turnsElsewhere(write)
  const saved = lastInBackground.then(() => saveInTurn(write))
  lastInBackground = saved.catch(() => {})
  return saved
}

/** Reads, and what the projector shows (kept in memory), wait for nobody. */
export function maySave(method: string, pathname: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return false
  }
  return !pathname.startsWith('/api/presentation/')
}
