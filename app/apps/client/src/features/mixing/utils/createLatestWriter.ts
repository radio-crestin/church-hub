/**
 * Sends one request at a time per key, latest wins: a fader dragged fast
 * sends as often as the server answers, never a backlog, and its last
 * position always arrives.
 */
export function createLatestWriter<T>(
  keyOf: (value: T) => string,
  send: (value: T) => Promise<unknown>,
  onError: (error: unknown) => void,
) {
  const waiting = new Map<string, T>()
  const sending = new Set<string>()

  async function flush(key: string) {
    if (!waiting.has(key)) return
    const value = waiting.get(key) as T
    waiting.delete(key)
    sending.add(key)
    try {
      await send(value)
    } catch (error) {
      waiting.delete(key)
      onError(error)
    } finally {
      sending.delete(key)
      void flush(key)
    }
  }

  return (value: T) => {
    const key = keyOf(value)
    waiting.set(key, value)
    if (!sending.has(key)) void flush(key)
  }
}
