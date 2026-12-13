/**
 * Loads the app anew on `address`, in place of the page it is on (an
 * invite's token stays out of the history): its start-up opens the page
 * there. A reload too when only the fragment differs (another shared
 * screen).
 */
export function startAppOn(address: string): void {
  const next = new URL(address, window.location.href)
  const { pathname, search } = window.location
  if (next.pathname !== pathname || next.search !== search) {
    window.location.replace(next.href)
    return
  }
  window.history.replaceState(null, '', next.href)
  window.location.reload()
}
