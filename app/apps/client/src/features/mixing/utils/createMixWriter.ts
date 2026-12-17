import { mixValueKey } from './mixValueKey'
import type { MixValue } from '../types'

/** A drag's id and whether this is its last value (server: TrackedApply.gesture). */
export interface MixGesture {
  id: string
  end: boolean
}

interface Waiting {
  value: MixValue
  gesture?: MixGesture
}

/**
 * Sends mix values one request at a time per parameter, latest wins: a fader
 * dragged fast sends as often as the console answers, never a backlog, and its
 * last position always arrives. A drag's end is never dropped: it carries the
 * last value, so the drag is logged as one change.
 */
export function createMixWriter(
  send: (value: MixValue, gesture?: MixGesture) => Promise<unknown>,
  onError: (error: unknown) => void,
  /** Called once a parameter has nothing more to send. */
  onIdle: (key: string) => void = () => {},
) {
  const waiting = new Map<string, Waiting>()
  const sending = new Set<string>()

  async function flush(key: string) {
    const next = waiting.get(key)
    if (!next) {
      onIdle(key)
      return
    }
    waiting.delete(key)
    sending.add(key)
    try {
      await send(next.value, next.gesture)
    } catch (error) {
      waiting.delete(key)
      onError(error)
    } finally {
      sending.delete(key)
      void flush(key)
    }
  }

  return (value: MixValue, gesture?: MixGesture) => {
    const key = mixValueKey(value)
    const queued = waiting.get(key)
    // A move queued behind an end of another drag keeps that end.
    const keepEnd = queued?.gesture?.end && queued.gesture.id !== gesture?.id
    if (keepEnd) void send(queued.value, queued.gesture).catch(onError)
    waiting.set(key, { value, gesture })
    if (!sending.has(key)) void flush(key)
  }
}
