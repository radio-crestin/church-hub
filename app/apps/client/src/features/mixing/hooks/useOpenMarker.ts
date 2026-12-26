import { useSyncExternalStore } from 'react'

/** The marker open in the Changes list, one at a time; `isNew` right after the flag put it, to write its note at once. */
export interface OpenMarker {
  id: number
  isNew: boolean
}

let open: OpenMarker | null = null
const listeners = new Set<() => void>()

export function openMarker(marker: OpenMarker | null): void {
  open = marker
  for (const listener of listeners) listener()
}

export function useOpenMarker(): OpenMarker | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => open,
  )
}
