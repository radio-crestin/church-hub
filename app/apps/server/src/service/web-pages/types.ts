/** Where a web page item goes, and what the lists call it. */
export interface WebPageConfig {
  url: string
  title: string
}

/** Why an address is refused, or a page isn't there to show. */
export type WebPageError =
  /** Not an http(s) address. */
  | 'address'
  /** Church Hub's own pages, or a page on this computer. */
  | 'own'
  /** The site doesn't answer. */
  | 'unreachable'
  /** It didn't load in time, or its web view stopped. */
  | 'stopped'
  /** No desktop app runs here to show it. */
  | 'no_app'

export type WebPageStatus = 'loading' | 'ready' | 'failed'

/** A page the desktop app keeps open, on the screens or waiting under them. */
export interface WebPage {
  id: string
  /** The presentation item it was opened from, if any, and that presentation. */
  itemId: number | null
  scheduleId: number | null
  /** The one of the control room's own button (openQuickPage.ts). */
  isQuick: boolean
  /** Where it is now: links followed in it move it on. */
  url: string
  title: string
  status: WebPageStatus
  /** Why it failed; on a page that is ready, why it didn't go on elsewhere. */
  error: WebPageError | null
  canGoBack: boolean
  /** Percent, as a browser's. */
  zoom: number
  /** The operator turned its sound off (off the screens it is always silent). */
  muted: boolean
  /** How loud it plays while its sound is on: percent of its own loudness. */
  volume: number
  /** The only part of it the screens show; null: all of it. */
  section: WebPageSection | null
}

/** A part of a page as it is on the preview: parts of its width and height (0–1). */
export interface WebPageSection {
  x: number
  y: number
  width: number
  height: number
}

/** Where a page stands in a presentation, as every presented step says it. */
export interface WebPageStep {
  scheduleId?: number
  scheduleItemIndex?: number
}

/** One thing a person does on the preview; x and y are parts of the page (0–1). */
export type WebPageInput =
  | { kind: 'move'; x: number; y: number }
  | { kind: 'down' | 'up'; x: number; y: number; clicks: number }
  | { kind: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { kind: 'text'; text: string }
  | { kind: 'key'; key: WebPageKey; shift: boolean; command: boolean }

/** The keys that are no text. `command`: Ctrl, or ⌘ on a Mac. */
export const WEB_PAGE_KEYS = [
  'Enter',
  'Tab',
  'Backspace',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'SelectAll',
] as const
export type WebPageKey = (typeof WEB_PAGE_KEYS)[number]
