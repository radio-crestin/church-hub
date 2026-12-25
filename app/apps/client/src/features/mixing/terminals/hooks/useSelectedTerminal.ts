import { useSyncExternalStore } from 'react'

import { SELECTED_TERMINAL_KEY } from '../constants'
import { OPEN_TERMINAL_EVENT } from '../openTerminal'

function onOpened(changed: () => void): () => void {
  window.addEventListener(OPEN_TERMINAL_EVENT, changed)
  return () => window.removeEventListener(OPEN_TERMINAL_EVENT, changed)
}

/** The session the Agents view shows on this device, also once openTerminal chooses another. */
export function useSelectedTerminal(): string | null {
  return useSyncExternalStore(onOpened, () =>
    localStorage.getItem(SELECTED_TERMINAL_KEY),
  )
}
