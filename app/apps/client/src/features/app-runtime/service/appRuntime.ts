/**
 * Where this window's server runs:
 * - `churchPc`: the church computer, the desktop app, its LAN page, or the
 *   web app connected to it over WebRTC
 * - `browser`: the church's server in this browser, the web app with the
 *   church computer off (features/browser-server)
 * - `guest`: a server in this browser for a guest, with no church
 *
 * Fixed for the page's life: a change of server reloads the page.
 */
export type AppRuntime = 'churchPc' | 'browser' | 'guest'

let runtime: AppRuntime = 'churchPc'

/** Set once by the web app's start, before the app loads. */
export function setAppRuntime(next: AppRuntime): void {
  runtime = next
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
