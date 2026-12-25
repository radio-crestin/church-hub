import { HUB_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'

const HUB = new URL(HUB_BACKEND_URL)
/** The web app's Android banner opens the app with this scheme (it takes no link from the browser). */
const APP_SCHEME = /^churchhub:/i

/**
 * The hub's page a link the phone handed over names, as its https address:
 * `https://hub.radiocrestin.ro/…`, or the banner's
 * `churchhub://hub.radiocrestin.ro/…` read the same. Null for anything else.
 */
export function hubUrlOf(link: string): URL | null {
  let url: URL
  try {
    // Read as an https address from the start: an Android WebView before
    // Chrome 130 finds no host in an address with a scheme of its own.
    url = new URL(link.replace(APP_SCHEME, HUB.protocol))
  } catch {
    return null
  }
  // A path such as `//other.site/…` would name another host.
  return url.origin === HUB.origin && !url.pathname.startsWith('//')
    ? url
    : null
}
