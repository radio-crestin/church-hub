import type { Bindings } from '../types'
import { isPublicPanel } from './panelPath'

/**
 * The web app's sign-in page, for the panel's "Open web app": WEB_APP_URL,
 * else /login on the panel's host when it is served on a public base (the
 * hub serves both); null on the admin listener, which no web app shares.
 */
export function webAppUrl(env: Bindings, requestUrl: string): string | null {
  if (env.WEB_APP_URL) return env.WEB_APP_URL
  return isPublicPanel(env) ? new URL('/login', requestUrl).toString() : null
}
