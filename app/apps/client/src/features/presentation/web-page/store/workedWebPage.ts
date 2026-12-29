import { useSyncExternalStore } from 'react'

/**
 * The web page this device's operator is working on in the control room, by
 * its id: the one got ready, or the one on the screens. Each device has its
 * own; which pages are open is the server's.
 */
let worked: string | null = null
const listeners = new Set<() => void>()

export function workOnWebPage(id: string | null) {
  if (id === worked) return
  worked = id
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useWorkedWebPageId = () =>
  useSyncExternalStore(subscribe, () => worked)
