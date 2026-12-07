import type { Bindings } from '../types'

/**
 * Where the panel is, as the browser sees it: on the public base it is
 * served on, the path createHubFetch gives (e.g. /api/admin); on the admin
 * listener, /admin. Its cookies are scoped to it.
 */
export const panelPath = (env: Bindings) => env.ADMIN_PANEL_PATH ?? '/admin'

/** Served on a public base (not the internal admin listener). */
export const isPublicPanel = (env: Bindings) => env.ADMIN_PANEL_PATH !== undefined
