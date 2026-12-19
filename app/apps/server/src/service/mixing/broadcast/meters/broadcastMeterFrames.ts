import { mixingLogger } from '../../logger'
import type { LevelsFrame } from '../../meters/types'

type Listener = (frame: LevelsFrame) => void

const listeners = new Set<Listener>()

/** Every broadcast meter frame while a page watches them; returns the unsubscribe. */
export function onBroadcastMeterFrame(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitBroadcastMeterFrame(frame: LevelsFrame): void {
  for (const listener of listeners) {
    try {
      listener(frame)
    } catch (error) {
      mixingLogger.error('A broadcast meter listener failed', {
        error: String(error),
      })
    }
  }
}
