/**
 * The current Church Hub backend, which churches' pages are read from
 * (`/sync/public/churches/:slug`): unlike a join link's default
 * (DEFAULT_SYNC_SERVICE_URL, the legacy one for released apps), pages
 * exist only on the current backend. docs/backend-endpoint.md
 */
export const CURRENT_BACKEND_URL = (
  import.meta.env.VITE_SYNC_SERVICE_URL ||
  'https://church-hub-api.radiocrestin.ro'
).replace(/\/+$/, '')
