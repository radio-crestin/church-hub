import type { RoutePermission } from '../middleware/route-permissions'
import type { Permission } from '../service/users'

const LT = '/api/live-translation'

/** Reading it: its page, or the settings. */
const READ: Permission[] = ['live_translation.use', 'settings.view']

/** Starting, stopping or clearing it: its page, or the control room. */
const RUN: Permission[] = ['live_translation.use', 'control_room.control']

/**
 * Who may use each Live Translation route. The page shows to
 * `live_translation.use`, which reads it and starts, stops or clears what
 * listeners hear, and reads its settings (API keys masked) and the listener
 * link; changing its settings and a new listener link need `settings.edit`.
 */
export const LIVE_TRANSLATION_PERMISSIONS: RoutePermission[] = [
  { method: 'GET', path: `${LT}/state`, permission: READ },
  { method: 'POST', path: `${LT}/start`, permission: RUN },
  { method: 'POST', path: `${LT}/stop`, permission: RUN },
  { method: 'POST', path: `${LT}/clear`, permission: RUN },
  { method: 'GET', path: `${LT}/devices`, permission: READ },
  { method: 'GET', path: `${LT}/settings`, permission: READ },
  { method: 'PUT', path: `${LT}/settings`, permission: 'settings.edit' },
  { method: 'GET', path: `${LT}/stream-secret`, permission: READ },
  {
    method: 'DELETE',
    path: `${LT}/link-changed`,
    permission: READ,
  },
  {
    method: 'POST',
    path: `${LT}/stream-secret/reset`,
    permission: 'settings.edit',
  },
  { method: 'GET', path: `${LT}/stream-info`, permission: READ },
]
