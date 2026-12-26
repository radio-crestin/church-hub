import { isWebApp } from '~/config'
import { HUB_URL } from '~/features/public-app/service/currentBackendUrl'

/**
 * The web app churches' pages are on (`<root>/<slug>`) and its sign-in
 * (signInUrlOf): this page's own on the web app, else the one the
 * church computer's server links to.
 */
export function webAppRoot(serverWebAppUrl: string | undefined): string {
  const root = isWebApp
    ? `${window.location.origin}${import.meta.env.BASE_URL}`
    : (serverWebAppUrl ?? HUB_URL)
  return root.replace(/\/+$/, '')
}
