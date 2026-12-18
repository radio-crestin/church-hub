import { mixingLogger } from '../logger'

/** A value the console took or reported changed, as the console has it (dB, Hz, 'ON'). */
export interface ConsoleValueChange {
  address: string
  value: string | number
  /** Church Hub wrote it (applyMix, or the console's echo of that write); else someone at the desk or in another app. */
  own: boolean
}

type Listener = (change: ConsoleValueChange) => void

const listeners = new Set<Listener>()

/** Every value change of the connected console, Church Hub's own writes included; returns the unsubscribe. */
export function onConsoleValue(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function emitConsoleValue(change: ConsoleValueChange): void {
  for (const listener of listeners) {
    try {
      listener(change)
    } catch (error) {
      mixingLogger.error('A console-value listener failed', {
        error: String(error),
      })
    }
  }
}
