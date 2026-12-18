import { mixingLogger } from '../logger'

/** How long one turn holds the queue: a write that never settles lets the next go after this. */
export const TURN_DEADLINE_MS = 30_000

let last: Promise<unknown> = Promise.resolve()

/**
 * Runs `step` once the restores and undos before it are done: each reads
 * the console and the log, then writes, so two at once (a double tap, an
 * agent and the operator) can't both undo the same group or restore over
 * each other's half. Church Hub connects to one console at a time, so this
 * is that console's queue, and every undo runs in it: the log's undo rows
 * are read and written only here, one turn after another. A turn that
 * hasn't settled after TURN_DEADLINE_MS stops holding the queue (its own
 * caller still waits for it).
 */
export function inConsoleTurn<T>(step: () => Promise<T>): Promise<T> {
  const run = last.then(step)
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<void>((resolve) => {
    timer = setTimeout(() => {
      mixingLogger.warn(
        'A restore or undo is still running: the next goes on',
        {
          afterMs: TURN_DEADLINE_MS,
        },
      )
      resolve()
    }, TURN_DEADLINE_MS)
  })
  last = Promise.race([run.catch(() => undefined), deadline]).finally(() =>
    clearTimeout(timer),
  )
  return run
}
