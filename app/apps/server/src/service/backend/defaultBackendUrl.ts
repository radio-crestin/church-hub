/**
 * The backend this version talks to when nothing else is set: the current
 * one (docs/backend-endpoint.md). Release builds bake the same address from
 * the BACKEND_PUBLIC_URL repo variable; development servers and review
 * builds, which bake nothing, use it too, so every build signs in and syncs
 * against the same backend.
 */
export const DEFAULT_BACKEND_URL = 'https://church-hub-api.radiocrestin.ro'
