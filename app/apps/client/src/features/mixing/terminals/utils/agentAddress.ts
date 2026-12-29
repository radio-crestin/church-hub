import { getApiUrl } from '~/config'
import { appPath } from '~/utils/appBasepath'

/** The desktop window's own address: it opens in no browser. */
const WINDOW_ADDRESS =
  /\b(?:https?:\/\/tauri\.localhost|tauri:\/\/localhost)\b/gi

/** A page of the app an agent links by its path, not a file on the computer. */
const APP_PAGE = /^\/(?:mixing|settings)(?=[/?#]|$)/

const OPENS_IN_A_BROWSER = /^(?:https?:\/\/|mailto:|tel:)/i

/** Where the app answers in a normal browser: its own server, or the page's origin. */
const appOrigin = () => getApiUrl() ?? window.location.origin

/** An agent's text with the desktop window's address turned into the one a browser opens. */
export const withBrowserAddresses = (text: string): string =>
  text.replace(WINDOW_ADDRESS, () => appOrigin())

/**
 * The address an agent's link opens in a browser, or null when it leads
 * nowhere there (a file, a relative path). Such a link must never become an
 * `href`: resolved against the desktop window's page it is that page's own
 * address (`http://tauri.localhost/…`), which the shell opens in the browser.
 */
export function agentAddress(link: string): string | null {
  if (APP_PAGE.test(link)) return new URL(appPath(link), appOrigin()).href
  const address = withBrowserAddresses(link)
  return OPENS_IN_A_BROWSER.test(address) ? address : null
}
