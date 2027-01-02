import { isMobile, isWebApp } from '~/config'
import { setStorageOnOwnCopy } from '~/utils/storageScope'

/**
 * Where this window's server runs:
 * - `churchPc`: the church computer, the desktop app, its LAN page, or the
 *   web app connected to it over WebRTC
 * - `browser`: the church's server in this browser, the web app with the
 *   church computer off (features/browser-server)
 * - `guest`: a server in this browser for a guest, with no church
 * - `demo`: the demo's server in this browser, a guest that stands in for
 *   the church computer's music player and live stream (simulated: the
 *   hymns play in the page, no OBS), so a visitor can try those pages
 *
 * Set as the app starts; the app goes from `browser` to `churchPc` by
 * itself once the church computer answers, drawn anew (changeServer).
 */
export type AppRuntime = 'churchPc' | 'browser' | 'guest' | 'demo'

let runtime: AppRuntime = 'churchPc'

/** Set before the app is drawn: by its start, and as it changes servers. */
export function setAppRuntime(next: AppRuntime): void {
  runtime = next
  setStorageOnOwnCopy(next === 'browser')
  // Shown on the page, so a test can tell which server the app runs on.
  document.documentElement.dataset.appRuntime = next
}

export function getAppRuntime(): AppRuntime {
  return runtime
}

/** Whether the church computer serves this app: its OBS, music, audio. */
export function hasChurchPc(): boolean {
  return runtime === 'churchPc'
}

/**
 * Whether the app offers what only the church computer's own app does (its
 * song sources, sharing songs and screens, its MIDI): never on the web
 * app, nor on a phone running the church by itself.
 */
export function hasPcTools(): boolean {
  return !isWebApp && hasChurchPc()
}

/**
 * Whether this is the phone app on its own copy of the church, the computer
 * and its projector off. The web app on its own copy opens screens itself.
 */
export function isPhoneWithoutPc(): boolean {
  return isMobile() && runtime === 'browser'
}

/** Whether this app has no church at all: a guest, or the demo. */
export function isGuestRuntime(): boolean {
  return runtime === 'guest' || runtime === 'demo'
}

/**
 * Whether the church computer's music player and live stream answer: the
 * computer's own, or the demo's stand-ins for them.
 */
export function hasPcMedia(): boolean {
  return runtime === 'churchPc' || runtime === 'demo'
}
