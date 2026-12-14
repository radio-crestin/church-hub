import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/**
 * Who may use each Mixing route: reading the console, its changes and locks
 * needs `mixing.view`; changing its sound, undoing and resuming
 * `mixing.control`; choosing which console to connect (finding, connecting,
 * disconnecting) and the preacher's channel `mixing.setup`.
 */
export const MIXING_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/status`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/state`, permission: 'mixing.view' },
  { method: 'GET', path: `${MX}/settings`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/apply`, permission: 'mixing.control' },
  { method: 'POST', path: `${MX}/discover`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/connect`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/disconnect`, permission: 'mixing.setup' },
  { method: 'GET', path: `${MX}/changes`, permission: 'mixing.view' },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/\d+\/undo$/,
    permission: 'mixing.control',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/groups\/[\w-]+\/undo$/,
    permission: 'mixing.control',
  },
  { method: 'GET', path: `${MX}/locks`, permission: 'mixing.view' },
  { method: 'POST', path: `${MX}/locks/resume`, permission: 'mixing.control' },
  { method: 'GET', path: `${MX}/safety`, permission: 'mixing.view' },
  { method: 'PUT', path: `${MX}/safety`, permission: 'mixing.setup' },
  // Test servers only (CHURCH_HUB_TEST_MIXING_HOOKS): 404 elsewhere.
  {
    method: 'POST',
    path: `${MX}/test/apply-tracked`,
    permission: 'mixing.control',
  },
]
