import { useSyncExternalStore } from 'react'

import { onServerChange } from '~/features/app-runtime/service/serverChange'

/**
 * The web page this device's operator is working on in the control room, by
 * its id: the one got ready, or the one on the screens. Each device has its
 * own; which pages are open is the server's.
 */
let worked: string | null = null
/** The page last on the screens, until other content takes its place. */
let presented: string | null = null
/** The page opened to be shown, until the operator shows it or sets it up first. */
let undecided: string | null = null
/** The page whose address the operator is to type now. */
let toAddress: string | null = null
const listeners = new Set<() => void>()

onServerChange({
  forget: () => {
    worked = null
    presented = null
    undecided = null
    toAddress = null
    notify()
  },
})

export function workOnWebPage(id: string | null) {
  if (id === worked) return
  worked = id
  notify()
}

/** The operator opened a page to show it: the preview asks when. */
export function askWhenToShow(id: string) {
  workOnWebPage(id)
  setUndecided(id)
}

/** The operator opened a page that leads nowhere yet: the keyboard goes to its address. */
export function typeAddressOf(id: string) {
  workOnWebPage(id)
  setToAddress(id)
}

/** The keyboard is there. */
export const addressHasKeyboard = () => setToAddress(null)

function setToAddress(id: string | null) {
  if (id === toAddress) return
  toAddress = id
  notify()
}

/** The page is shown, or set up first. */
export const decideWhenToShow = () => setUndecided(null)

function setUndecided(id: string | null) {
  if (id === undecided) return
  undecided = id
  notify()
}

function notify() {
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
  if (shownId && shownId === undecided) decideWhenToShow()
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

export const useUndecidedWebPageId = () =>
  useSyncExternalStore(subscribe, () => undecided)

export const useWebPageIdToAddress = () =>
  useSyncExternalStore(subscribe, () => toAddress)
