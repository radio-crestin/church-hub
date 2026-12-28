import type { RoutePermission } from '../middleware/route-permissions'
import type { Permission } from '../service/users'

const YT = '/api/livestream/youtube'
const OBS = '/api/livestream/obs'

/** Reading the stream: its page, or the settings with its setup. */
export const READ_LIVESTREAM: Permission[] = ['livestream.use', 'settings.view']

/** Running it: its page, or the control room (a program switches scenes). */
export const RUN_LIVESTREAM: Permission[] = [
  'livestream.use',
  'control_room.control',
]

/**
 * Who hears over the WebSocket how the livestream does: who reads or runs it.
 * Those messages carry the video's id, which opens an unlisted video for
 * anyone who has it.
 */
export const LIVESTREAM_VIEWERS: readonly Permission[] = [
  ...new Set([...READ_LIVESTREAM, ...RUN_LIVESTREAM]),
]

/**
 * Who may use each Live Stream route. The page shows to `livestream.use`,
 * which reads it and starts or stops what goes out (the stream, a
 * broadcast, a scene, the OBS connection); changing its setup (accounts,
 * OBS, scenes) needs `settings.edit`.
 */
export const LIVESTREAM_PERMISSIONS: RoutePermission[] = [
  { method: 'POST', path: `${YT}/sign-in`, permission: 'settings.edit' },
  // From the app's callback page, often in a browser with no session: the
  // single-use state an editor's sign-in issued is what allows it.
  { method: 'POST', path: `${YT}/tokens`, permission: 'settings.view' },
  { method: 'GET', path: `${YT}/status`, permission: READ_LIVESTREAM },
  { method: 'DELETE', path: `${YT}/logout`, permission: 'settings.edit' },
  {
    method: 'POST',
    path: `${YT}/broadcast`,
    permission: RUN_LIVESTREAM,
  },
  {
    method: 'GET',
    path: `${YT}/broadcast/active`,
    permission: READ_LIVESTREAM,
  },
  {
    method: 'PUT',
    path: /^\/api\/livestream\/youtube\/broadcast\/[^/]+\/end$/,
    permission: RUN_LIVESTREAM,
  },
  { method: 'GET', path: `${YT}/streams`, permission: READ_LIVESTREAM },
  {
    method: 'GET',
    path: `${YT}/broadcasts/upcoming`,
    permission: READ_LIVESTREAM,
  },
  {
    method: 'GET',
    path: `${YT}/broadcasts/completed`,
    permission: READ_LIVESTREAM,
  },
  { method: 'GET', path: `${YT}/playlists`, permission: READ_LIVESTREAM },
  { method: 'GET', path: `${YT}/categories`, permission: READ_LIVESTREAM },
  {
    method: 'GET',
    path: /^\/api\/livestream\/youtube\/broadcasts\/[^/]+\/template$/,
    permission: READ_LIVESTREAM,
  },
  { method: 'GET', path: `${YT}/config`, permission: READ_LIVESTREAM },
  { method: 'PUT', path: `${YT}/config`, permission: 'settings.edit' },

  { method: 'GET', path: `${OBS}/status`, permission: READ_LIVESTREAM },
  {
    method: 'POST',
    path: `${OBS}/connect`,
    // Mixing connects it too: for the cameras, and to give OBS its sound.
    permission: [...RUN_LIVESTREAM, 'mixing.setup'],
  },
  {
    method: 'POST',
    path: `${OBS}/disconnect`,
    permission: RUN_LIVESTREAM,
  },
  { method: 'GET', path: `${OBS}/scenes`, permission: READ_LIVESTREAM },
  { method: 'POST', path: `${OBS}/scenes/sync`, permission: 'settings.edit' },
  { method: 'POST', path: `${OBS}/scenes`, permission: 'settings.edit' },
  {
    method: 'DELETE',
    path: /^\/api\/livestream\/obs\/scenes\/\d+$/,
    permission: 'settings.edit',
  },
  {
    method: 'PUT',
    path: /^\/api\/livestream\/obs\/scenes\/\d+$/,
    permission: 'settings.edit',
  },
  { method: 'PUT', path: `${OBS}/scenes/reorder`, permission: 'settings.edit' },
  { method: 'GET', path: `${OBS}/shortcuts`, permission: READ_LIVESTREAM },
  {
    method: 'GET',
    path: `${OBS}/scene-automation`,
    permission: READ_LIVESTREAM,
  },
  {
    method: 'PUT',
    path: `${OBS}/scene-automation`,
    permission: 'settings.edit',
  },
  {
    method: 'POST',
    path: /^\/api\/livestream\/obs\/scene\/.+$/,
    permission: RUN_LIVESTREAM,
  },
  {
    method: 'POST',
    path: `${OBS}/stream/start`,
    permission: RUN_LIVESTREAM,
  },
  {
    method: 'POST',
    path: `${OBS}/stream/stop`,
    permission: RUN_LIVESTREAM,
  },
  { method: 'GET', path: `${OBS}/config`, permission: READ_LIVESTREAM },
  { method: 'PUT', path: `${OBS}/config`, permission: 'settings.edit' },

  {
    method: 'GET',
    path: '/api/livestream/message',
    permission: READ_LIVESTREAM,
  },
  {
    method: 'GET',
    path: '/api/livestream/message/template',
    permission: READ_LIVESTREAM,
  },
  {
    method: 'PUT',
    path: '/api/livestream/message/template',
    permission: 'settings.edit',
  },
]
