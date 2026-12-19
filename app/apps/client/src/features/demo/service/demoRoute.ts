import { createMemoryHistory, type RouterHistory } from '@tanstack/react-router'

import { isDemoPage } from '../demoPaths'

/** Where the demo's history starts, until it opens its song: Songs. */
const SONGS_PAGE = '/songs'

let history: RouterHistory | null = null

/**
 * The demo's history: in memory, so its address stays `/demo` (a reload is
 * the demo again, from the start) while the app moves between its pages.
 * It starts on Songs, never on the app's start page (`/`, which goes to the
 * control room or a kiosk page), so a router made before the demo's song
 * is known (the phone app's) never opens anything else.
 */
function memoryHistory(): RouterHistory {
  history ??= createMemoryHistory({ initialEntries: [SONGS_PAGE] })
  return history
}

/** The demo's router history; undefined off the demo: the browser's own. */
export function demoHistory(): RouterHistory | undefined {
  return isDemoPage() ? memoryHistory() : undefined
}

/** Puts the demo on `path` in place, before or after its router exists. */
export function openDemoAt(path: string): void {
  memoryHistory().replace(path)
}

/** Below the tab bar's breakpoint (app-layout) the app lays out for a phone. */
const isPhoneLayout = () => !window.matchMedia('(min-width: 768px)').matches

/**
 * Every demo (the landing's and the phone's) opens on Songs, whatever the
 * app would reopen: on a phone its list, under the Songs tab; wider, the
 * song it set live (seedDemo) beside the list, the view the landing shows.
 */
export function openDemoStartPage(songId: number): void {
  openDemoAt(isPhoneLayout() ? SONGS_PAGE : `${SONGS_PAGE}/${songId}`)
}
