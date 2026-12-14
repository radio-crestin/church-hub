import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/** A mix layer's own path: the default mix, or an override per OBS scene or song. */
export const MIX_LAYER_PATH =
  /^\/api\/mixing\/mixes\/(default|(scene|song)\/[^/]+)$/

/**
 * Who may use the default mix, its overrides and the following switch:
 * reading needs `mixing.view`; changing a mix or pausing `mixing.control`.
 */
export const MIXING_FOLLOW_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/mixes`, permission: 'mixing.view' },
  { method: 'PUT', path: MIX_LAYER_PATH, permission: 'mixing.control' },
  { method: 'PATCH', path: MIX_LAYER_PATH, permission: 'mixing.control' },
  { method: 'DELETE', path: MIX_LAYER_PATH, permission: 'mixing.control' },
  {
    method: 'POST',
    path: `${MX}/mixes/default/capture`,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/following`, permission: 'mixing.view' },
  { method: 'PUT', path: `${MX}/following`, permission: 'mixing.control' },
]
