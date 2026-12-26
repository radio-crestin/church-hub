import { useEffect, useRef } from 'react'

import { type TabShortcut, tabShortcut } from '../utils/tabShortcut'

/**
 * The tab shortcuts, wherever the keyboard is in the Agents view: a terminal
 * takes every key, Tab too, so without them nothing else is reached from it.
 * They are taken before the terminal sees them.
 */
export function useTabShortcuts(
  enabled: boolean,
  onShortcut: (shortcut: TabShortcut) => void,
) {
  const latest = useRef(onShortcut)
  latest.current = onShortcut
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (event: KeyboardEvent) => {
      const shortcut = tabShortcut(event)
      if (!shortcut) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat || shortcut !== 'new') latest.current(shortcut)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [enabled])
}
