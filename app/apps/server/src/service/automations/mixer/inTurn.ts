let last: Promise<unknown> = Promise.resolve()

/** Runs one thing at a time on the mixers: a step never reads what a try is still writing. */
export function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = last.then(work)
  last = turn.catch(() => undefined)
  return turn
}
