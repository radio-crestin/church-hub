/** Per session id: the replace running now, or the last one, settled. */
const queues = new Map<string, Promise<unknown>>()

/**
 * Runs `replace` once every earlier replace of the same session has
 * settled, so a second switch or restart (a double tap, a second
 * administrator) waits for the first and then sees the session as it left
 * it, rather than ending a program the first is still starting.
 */
export function oneReplaceAtATime<T>(
  id: string,
  replace: () => Promise<T>,
): Promise<T> {
  const previous = queues.get(id) ?? Promise.resolve()
  const next = previous.then(replace)
  const settled = next.catch(() => undefined)
  queues.set(id, settled)
  void settled.then(() => {
    if (queues.get(id) === settled) queues.delete(id)
  })
  return next
}
