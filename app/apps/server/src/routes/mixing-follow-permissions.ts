import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/** A mix layer's own path: the default mix, or an override per OBS scene or song. */
export const MIX_LAYER_PATH =
  /^\/api\/mixing\/mixes\/(default|(scene|song)\/[^/]+)$/

/**
 * Who may use the default mix, its overrides and the following switch:
 * reading them, changing a mix and pausing all need `mixing.use`.
 */
export const MIXING_FOLLOW_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/mixes`, permission: 'mixing.use' },
  { method: 'PUT', path: MIX_LAYER_PATH, permission: 'mixing.use' },
  { method: 'PATCH', path: MIX_LAYER_PATH, permission: 'mixing.use' },
  { method: 'DELETE', path: MIX_LAYER_PATH, permission: 'mixing.use' },
  {
    method: 'POST',
    path: `${MX}/mixes/default/capture`,
    permission: 'mixing.use',
  },
  { method: 'GET', path: `${MX}/following`, permission: 'mixing.use' },
  { method: 'PUT', path: `${MX}/following`, permission: 'mixing.use' },
]
