import type { RoutePermission } from '../middleware/route-permissions'

const MX = '/api/mixing'

/**
 * Who may use each Mixing route: whoever may open the page (`mixing.use`)
 * reads the console, its changes and locks, changes its sound, undoes and
 * resumes; choosing which console to connect (finding, connecting,
 * disconnecting) and the preacher's channel need `mixing.setup`.
 */
export const MIXING_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${MX}/status`, permission: 'mixing.use' },
  { method: 'GET', path: `${MX}/state`, permission: 'mixing.use' },
  { method: 'GET', path: `${MX}/settings`, permission: 'mixing.use' },
  { method: 'POST', path: `${MX}/apply`, permission: 'mixing.use' },
  { method: 'POST', path: `${MX}/discover`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/connect`, permission: 'mixing.setup' },
  { method: 'POST', path: `${MX}/disconnect`, permission: 'mixing.setup' },
  { method: 'GET', path: `${MX}/changes`, permission: 'mixing.use' },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/\d+\/undo$/,
    permission: 'mixing.use',
  },
  {
    method: 'POST',
    path: /^\/api\/mixing\/changes\/groups\/[\w-]+\/undo$/,
    permission: 'mixing.use',
  },
  { method: 'GET', path: `${MX}/locks`, permission: 'mixing.use' },
  { method: 'POST', path: `${MX}/locks/resume`, permission: 'mixing.use' },
  { method: 'GET', path: `${MX}/safety`, permission: 'mixing.use' },
  { method: 'PUT', path: `${MX}/safety`, permission: 'mixing.setup' },
  // Test servers only (CHURCH_HUB_TEST_MIXING_HOOKS): 404 elsewhere.
  {
    method: 'POST',
    path: `${MX}/test/apply-tracked`,
    permission: 'mixing.use',
  },
]
