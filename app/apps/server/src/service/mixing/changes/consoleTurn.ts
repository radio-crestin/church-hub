let last: Promise<unknown> = Promise.resolve()

/**
 * Runs `step` once the restores and undos before it are done: each reads
 * the console and the log, then writes, so two at once (a double tap, an
 * agent and the operator) can't both undo the same group or restore over
 * each other's half. Church Hub connects to one console at a time, so this
 * is that console's queue.
 */
export function inConsoleTurn<T>(step: () => Promise<T>): Promise<T> {
  const run = last.then(step)
  last = run.catch(() => undefined)
  return run
}
