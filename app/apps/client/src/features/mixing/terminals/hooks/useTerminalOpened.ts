import { useSyncExternalStore } from 'react'

import { useEffectOnChange } from '~/hooks/useEffectOnChange'
import { OPEN_TERMINAL_EVENT, timesTerminalOpened } from '../openTerminal'

function onOpened(changed: () => void): () => void {
  window.addEventListener(OPEN_TERMINAL_EVENT, changed)
  return () => window.removeEventListener(OPEN_TERMINAL_EVENT, changed)
}

/** Runs `show` once a session was opened (openTerminal), also while the page was hidden: as it comes back. */
export function useTerminalOpened(show: () => void): void {
  const times = useSyncExternalStore(onOpened, timesTerminalOpened)
  useEffectOnChange(() => {
    if (times > 0) show()
  }, [times])
}
