import { useSyncExternalStore } from 'react'

/**
 * The web page this device's operator is working on in the control room, by
 * its id: the one got ready, or the one on the screens. Each device has its
 * own; which pages are open is the server's.
 */
let worked: string | null = null
/** The page last on the screens, until other content takes its place. */
let presented: string | null = null
const listeners = new Set<() => void>()

export function workOnWebPage(id: string | null) {
  if (id === worked) return
  worked = id
  for (const listener of listeners) listener()
}

/** Whether the preview goes where the screens go: the operator opened no other page. */
const followsScreens = () => worked === null || worked === presented

interface OnScreens {
  /** The page presented, hidden or not. */
  presentedId: string | null
  shownId: string | null
  /** Something that is no web page is on them. */
  isOther: boolean
}

/** What is on the screens now; a page got ready meanwhile keeps the preview. */
export function followScreens({ presentedId, shownId, isOther }: OnScreens) {
  if (followsScreens()) {
    if (shownId) workOnWebPage(shownId)
    else if (isOther) workOnWebPage(null)
  }
  if (presentedId || isOther) presented = presentedId
}

/** A page is on its way to the screens. */
export function followWaiting(id: string) {
  if (followsScreens()) workOnWebPage(id)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useWorkedWebPageId = () =>
  useSyncExternalStore(subscribe, () => worked)
