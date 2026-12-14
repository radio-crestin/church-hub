import { mixingLogger } from './logger'
import type { MixingEvent } from './types'

type Listener = (event: MixingEvent) => void

const listeners = new Set<Listener>()

/** Status changes and strip changes, as they happen; returns the unsubscribe. */
export function onMixingEvent(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitMixingEvent(event: MixingEvent): void {
  for (const listener of listeners) {
    try {
      listener(event)
    } catch (error) {
      mixingLogger.error('A mixing listener failed', { error: String(error) })
    }
  }
}
