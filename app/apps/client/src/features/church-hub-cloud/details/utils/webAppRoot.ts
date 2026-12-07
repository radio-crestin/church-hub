import { isWebApp } from '~/config'

/** Church Hub's public host, when nothing else says it. */
const HUB_URL = 'https://hub.radiocrestin.ro'

/**
 * The web app churches' pages are on (`<root>/<slug>`) and its sign-in
 * (`<root>/login`): this page's own on the web app, else the one the
 * church computer's server links to.
 */
export function webAppRoot(serverWebAppUrl: string | undefined): string {
  const root = isWebApp
    ? `${window.location.origin}${import.meta.env.BASE_URL}`
    : (serverWebAppUrl ?? HUB_URL)
  return root.replace(/\/+$/, '')
}
