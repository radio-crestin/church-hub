import type { SharedScreenHub } from './types'

/** The hub in this process's memory: safe only with one replica. */
export function createMemoryHub(): SharedScreenHub {
  const listeners = new Map<string, Set<(message: string) => void>>()
  return {
    subscribe(channel, listener) {
      const set = listeners.get(channel) ?? new Set()
      set.add(listener)
      listeners.set(channel, set)
      return () => {
        set.delete(listener)
        if (set.size === 0) listeners.delete(channel)
      }
    },
    async subscribed() {},
    async publish(channel, message) {
      for (const listener of listeners.get(channel) ?? []) listener(message)
    },
    async viewers(channel) {
      return listeners.get(channel)?.size ?? 0
    },
  }
}
