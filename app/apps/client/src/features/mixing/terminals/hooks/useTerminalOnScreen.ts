import { useEffect, useSyncExternalStore } from 'react'

let onScreen: string | null = null
const listeners = new Set<() => void>()

function put(id: string | null): void {
  onScreen = id
  for (const changed of listeners) changed()
}

function subscribe(changed: () => void): () => void {
  listeners.add(changed)
  return () => listeners.delete(changed)
}

/** Says which session is on screen, while it is: not on another page, nor behind a phone's other tab. */
export function usePutOnScreen(id: string | undefined): void {
  useEffect(() => {
    put(id ?? null)
    return () => put(null)
  }, [id])
}

/** The session on screen now, whose question needs no notice; null when none is. */
export function useTerminalOnScreen(): string | null {
  return useSyncExternalStore(subscribe, () => onScreen)
}
