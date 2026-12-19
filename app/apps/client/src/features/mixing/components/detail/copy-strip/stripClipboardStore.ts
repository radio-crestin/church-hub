import { useSyncExternalStore } from 'react'

import type { StripTarget } from '../../../types'

/** The strip copied last (X AIR Edit's Copy), with the name it had; null before any copy. */
export interface CopiedStrip {
  target: StripTarget
  name: string
}

let copied: CopiedStrip | null = null
const listeners = new Set<() => void>()

export function copyStrip(strip: CopiedStrip): void {
  copied = strip
  for (const listener of listeners) listener()
}

/** The strip copied last, for the Detail pane's Paste. */
export function useCopiedStrip(): CopiedStrip | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => copied,
  )
}
