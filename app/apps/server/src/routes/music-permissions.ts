import type { RoutePermission } from '../middleware/route-permissions'

/**
 * Who may use each Music route. The page shows to `music.use`, which reads
 * the library, plays it and keeps its playlists; choosing the folders it
 * reads on this computer needs `settings.edit`.
 */
export const MUSIC_PERMISSIONS: RoutePermission[] = [
  {
    method: 'GET',
    path: '/api/music/player/status',
    permission: 'music.use',
  },
  { method: 'GET', path: '/api/music/folders', permission: 'music.use' },
  { method: 'POST', path: '/api/music/folders', permission: 'settings.edit' },
  {
    method: 'DELETE',
    path: /^\/api\/music\/folders\/\d+$/,
    permission: 'settings.edit',
  },
  {
    method: 'PUT',
    path: /^\/api\/music\/folders\/\d+$/,
    permission: 'settings.edit',
  },
  {
    method: 'POST',
    path: /^\/api\/music\/folders\/\d+\/sync$/,
    permission: 'settings.edit',
  },
  { method: 'GET', path: '/api/music/files', permission: 'music.use' },
  {
    method: 'GET',
    path: /^\/api\/music\/files\/\d+$/,
    permission: 'music.use',
  },
  { method: 'GET', path: '/api/music/playlists', permission: 'music.use' },
  { method: 'POST', path: '/api/music/playlists', permission: 'music.use' },
  {
    method: 'GET',
    path: /^\/api\/music\/playlists\/\d+$/,
    permission: 'music.use',
  },
  {
    method: 'DELETE',
    path: /^\/api\/music\/playlists\/\d+$/,
    permission: 'music.use',
  },
  {
    method: 'POST',
    path: /^\/api\/music\/playlists\/\d+\/items$/,
    permission: 'music.use',
  },
  {
    method: 'DELETE',
    path: /^\/api\/music\/playlists\/\d+\/items\/\d+$/,
    permission: 'music.use',
  },
  {
    method: 'PUT',
    path: /^\/api\/music\/playlists\/\d+\/items\/reorder$/,
    permission: 'music.use',
  },
]
