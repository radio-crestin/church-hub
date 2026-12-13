import { HUB_BACKEND_URL } from '~/features/public-app/service/currentBackendUrl'

const HUB = new URL(HUB_BACKEND_URL)
/** The web app's Android banner opens the app with this scheme (it takes no link from the browser). */
const APP_SCHEME = 'churchhub:'

/**
 * The hub's page a link the phone handed over names, as its https address:
 * `https://hub.radiocrestin.ro/…`, or the banner's
 * `churchhub://hub.radiocrestin.ro/…` read the same. Null for anything else.
 */
export function hubUrlOf(link: string): URL | null {
  let url: URL
  try {
    url = new URL(link)
  } catch {
    return null
  }
  if (url.origin === HUB.origin) return url
  if (url.protocol !== APP_SCHEME || url.host !== HUB.host) return null
  const page = new URL(
    `${url.pathname || '/'}${url.search}${url.hash}`,
    HUB.origin,
  )
  // A path such as `//other.site/…` would name another host.
  return page.origin === HUB.origin ? page : null
}
