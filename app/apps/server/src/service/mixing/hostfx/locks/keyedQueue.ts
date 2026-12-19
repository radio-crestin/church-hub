/**
 * Runs steps one after another per key, each once the one before it settled
 * (a failed step lets the next go): two edits of the same thing can't read it,
 * both await, and write over each other. Not re-entrant: a step that waits
 * for another step of its own key never ends.
 */
export function keyedQueue() {
  const tails = new Map<string, Promise<unknown>>()
  return function inTurn<T>(key: string, step: () => Promise<T>): Promise<T> {
    const run = (tails.get(key) ?? Promise.resolve()).then(step)
    const tail = run.catch(() => undefined)
    tails.set(key, tail)
    void tail.then(() => {
      if (tails.get(key) === tail) tails.delete(key)
    })
    return run
  }
}
