import { useSyncExternalStore } from 'react'

/** An undo that would remove a mixer, waiting for the person's yes. */
export interface MixerRemovalQuestion {
  /** The mixer's name; '' when it has none of its own. */
  name: string
  onConfirm: () => void
}

let question: MixerRemovalQuestion | null = null
const listeners = new Set<() => void>()

/** Asks it, wherever Undo was pressed (MixerRemovalHost shows it); null closes it. */
export function askMixerRemoval(next: MixerRemovalQuestion | null): void {
  question = next
  for (const listener of listeners) listener()
}

export function useMixerRemovalQuestion(): MixerRemovalQuestion | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => question,
  )
}
