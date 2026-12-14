import type { MixParam } from './mixParamOfAddress'
import { mixingLogger } from '../logger'

/** A mix parameter changed by someone else: on the console, in X32-Edit or X Air Edit. Values as the console has them. */
export interface OutsideChange extends MixParam {
  address: string
  /** null when the console's value before wasn't known (a send nobody read yet). */
  before: string | number | null
  value: string | number
}

type Listener = (change: OutsideChange) => void

const listeners = new Set<Listener>()

/** Mix parameters the console reports changed by someone else, never Church Hub's own writes; returns the unsubscribe. */
export function onOutsideChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitOutsideChange(change: OutsideChange): void {
  for (const listener of listeners) {
    try {
      listener(change)
    } catch (error) {
      mixingLogger.error('An outside-change listener failed', {
        error: String(error),
      })
    }
  }
}
