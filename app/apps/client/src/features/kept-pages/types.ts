import type { AnyRouter, ParsedLocation } from '@tanstack/react-router'

import type { HiddenPageText } from '~/features/app-runtime/service/unsavedText'

/** A portal of a kept page: where the box it renders in goes. */
export interface PagePortalPlace {
  container: Element | DocumentFragment
  /** Whether the page still renders it: one closed on return goes away. */
  isOpen: boolean
  /** Told when it is put there, from its page's first frame on; what it returns, when it is taken away. */
  onPut?: () => () => void
  onTaken?: () => void
}

/** The data a hidden page shows and saves, kept in memory for its return. */
export interface HeldData {
  hold: () => void
  release: () => void
}

/** A page of the app that stays ready after the user leaves it. */
export interface KeptPage {
  id: number
  /** The router as this page sees it (createPageRouter). */
  router: AnyRouter
  /** Where it is open; once hidden, where it was left. */
  address: ParsedLocation | null
  /** Holds the page's elements: in the document only while it shows. */
  box: HTMLElement
  isShown: boolean
  /** Not kept any more: nothing may be held for it. */
  isLetGo: boolean
  /** The user threw its unsaved changes away on leaving: it isn't kept. */
  isDiscarded: boolean
  /** An editor in it has changes that only its Save keeps. */
  hasUnsavedEditor: boolean
  /** Its portals (menus, a phone's bars), by the box they render in. */
  portals: Map<HTMLElement, PagePortalPlace>
  /** Where each area scrolled in it was left: [top, left]. */
  scrolled: Map<Element, [number, number]>
  stopFollowingScroll: () => void
  /** Frees what it holds besides, once it isn't kept any more. */
  onLetGo: Set<() => void>
  /** The backgrounds that were playing when it was left. */
  playing: HTMLVideoElement[]
  /** What was live when it was left: what it still shows as live. */
  live: unknown
  /** While it is hidden. */
  data: HeldData | null
  text: HiddenPageText | null
}

/** The page an address leads to. */
export interface OpenPage {
  /** Which page it is: one of each is kept. */
  key: string
  /** Its exact address (a song, a search): another one opens afresh. */
  item: string
}

export interface KeptEntry extends OpenPage {
  page: KeptPage
  /** How often it came back to something else live (useLiveReturns). */
  liveReturns: number
}
