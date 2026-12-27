import type { AnyRouter, ParsedLocation } from '@tanstack/react-router'

import type { HiddenPageText } from '~/features/app-runtime/service/unsavedText'

/** A portal of a kept page: where the box it renders in goes. */
export interface PagePortalPlace {
  container: Element | DocumentFragment
  /** Whether the page still renders it: one closed on return goes away. */
  isOpen: boolean
}

/** The data a hidden page shows, kept in memory for its return. */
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
  /** Its portals (menus, a phone's bars), by the box they render in. */
  portals: Map<HTMLElement, PagePortalPlace>
  /** Where each area scrolled in it was left: [top, left]. */
  scrolled: Map<Element, [number, number]>
  stopFollowingScroll: () => void
  /** The backgrounds that were playing when it was left. */
  playing: HTMLVideoElement[]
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
}
