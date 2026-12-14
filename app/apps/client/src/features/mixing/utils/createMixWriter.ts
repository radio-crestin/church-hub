import { mixValueKey } from './mixValueKey'
import type { MixValue } from '../types'

/**
 * Sends mix values one request at a time per parameter, latest wins: a fader
 * dragged fast sends as often as the console answers, never a backlog, and its
 * last position always arrives.
 */
export function createMixWriter(
  send: (value: MixValue) => Promise<unknown>,
  onError: (error: unknown) => void,
) {
  const waiting = new Map<string, MixValue>()
  const sending = new Set<string>()

  async function flush(key: string) {
    const value = waiting.get(key)
    if (!value) return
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

  return (value: MixValue) => {
    const key = mixValueKey(value)
    waiting.set(key, value)
    if (!sending.has(key)) void flush(key)
  }
}
