/**
 * The current Church Hub backend, under the hub's `/api`: churches' pages
 * (`/sync/public/churches/:slug`), the web sign-in and members are read from
 * it. Unlike a join link's default (DEFAULT_SYNC_SERVICE_URL, the legacy one
 * for released apps), these exist only on the current backend; the web app
 * on its older host (church-hub.radiocrestin.ro) uses it too.
 * docs/backend-endpoint.md
 */
export const CURRENT_BACKEND_URL = (
  import.meta.env.VITE_SYNC_SERVICE_URL || 'https://hub.radiocrestin.ro/api'
).replace(/\/+$/, '')

/**
 * The hub's backend: a short link (join, screen) resolving through it
 * names no service (`s`); one through any other names it.
 */
export const HUB_BACKEND_URL = 'https://hub.radiocrestin.ro/api'
