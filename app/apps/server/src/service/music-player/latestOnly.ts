/**
 * Sends values one after another, dropping those a newer one overtook while
 * the one before was on its way: a dragged slider never falls behind, and its
 * last value is the last one sent. The promise ends once all are sent.
 */
export function latestOnly<T>(
  send: (value: T) => Promise<unknown>,
): (value: T) => Promise<void> {
  let waiting: { value: T } | null = null
  let sending: Promise<void> | null = null

  async function sendAll(): Promise<void> {
    while (waiting) {
      const { value } = waiting
      waiting = null
      await send(value)
    }
    sending = null
  }

  return (value) => {
    waiting = { value }
    sending ??= sendAll()
    return sending
  }
}
