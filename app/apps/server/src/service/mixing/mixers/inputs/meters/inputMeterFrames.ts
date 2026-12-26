import { mixingLogger } from '../../../logger'
import type { LevelsFrame } from '../../../meters/types'

type Listener = (frame: LevelsFrame) => void

const listeners = new Set<Listener>()

/** Every frame of the sound inputs' levels while a page watches them; returns the unsubscribe. */
export function onInputMeterFrame(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitInputMeterFrame(frame: LevelsFrame): void {
  for (const listener of listeners) {
    try {
      listener(frame)
    } catch (error) {
      mixingLogger.error('An input meter listener failed', {
        error: String(error),
      })
    }
  }
}
