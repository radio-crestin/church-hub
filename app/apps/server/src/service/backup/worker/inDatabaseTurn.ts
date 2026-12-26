let last: Promise<unknown> = Promise.resolve()

/**
 * Runs `work` once whatever asked before it is done: a snapshot reads
 * app.db on a connection of its own, and a restore replaces that file, so
 * one never meets the other (Windows refuses to replace an open file).
 */
export function inDatabaseTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = last.then(work)
  last = mine.catch(() => {})
  return mine
}
