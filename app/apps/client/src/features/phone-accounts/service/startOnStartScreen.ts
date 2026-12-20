/** Which view of the start screen opens (features/phone-start). */
export type StartScreenView = 'start' | 'connect'

/** The view the next start opens on, once (the router's history replaces a page's state). */
const VIEW_KEY = 'church-hub-phone-start-view'

/**
 * Loads the app anew on the phone's start screen, `view` open on it. A new
 * page: every retry, tunnel and socket of the one it leaves stops with it.
 */
export function startOnStartScreen(view: StartScreenView = 'start'): void {
  if (view === 'connect') sessionStorage.setItem(VIEW_KEY, view)
  window.location.replace(import.meta.env.BASE_URL)
}

/** The view startOnStartScreen asked for, taken once; else the first. */
export function takeStartScreenView(): StartScreenView {
  const view = sessionStorage.getItem(VIEW_KEY)
  sessionStorage.removeItem(VIEW_KEY)
  return view === 'connect' ? 'connect' : 'start'
}
