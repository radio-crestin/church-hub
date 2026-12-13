import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/**
 * Who may use each Mixing route: reading the console needs `mixing.view`,
 * changing its sound `mixing.control`, and choosing which console to connect
 * (finding, connecting, disconnecting) `mixing.setup`.
 */
export const MIXING_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/status`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/state`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/apply`, permission: 'mixing.control' },
  { method: 'POST', path: `${MX}/discover`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/connect`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/disconnect`, permission: 'mixing.setup' },
]
