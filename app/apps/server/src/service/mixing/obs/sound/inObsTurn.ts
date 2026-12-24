let last: Promise<unknown> = Promise.resolve()

/** One at a time: hiding and showing the same sources in OBS never cross. */
export function inObsTurn<T>(work: () => Promise<T>): Promise<T> {
  const next = last.then(work, work)
  last = next.catch(() => undefined)
  return next
}
