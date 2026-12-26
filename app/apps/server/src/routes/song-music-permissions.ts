import type { RoutePermission } from '../middleware/route-permissions'

/**
 * Who may use each route of the songs' music: `music.use`, as the rest of the
 * Music page, and `control_room.control` for what goes on the screens.
 */
export const SONG_MUSIC_PERMISSIONS: RoutePermission[] = [
  {
    method: 'GET',
    path: '/api/music/song-suggestions',
    permission: 'music.use',
  },
  { method: 'POST', path: '/api/music/song-links', permission: 'music.use' },
  {
    method: 'DELETE',
    path: /^\/api\/music\/files\/\d+\/songs\/\d+$/,
    permission: 'music.use',
  },
  {
    method: 'GET',
    path: /^\/api\/songs\/\d+\/music$/,
    permission: 'music.use',
  },
  {
    method: 'GET',
    path: /^\/api\/music\/files\/\d+\/timing$/,
    permission: 'music.use',
  },
  {
    method: 'PUT',
    path: /^\/api\/music\/files\/\d+\/timing$/,
    permission: 'music.use',
  },
  {
    method: 'POST',
    path: /^\/api\/music\/files\/\d+\/timing\/(play|stop)$/,
    permission: 'music.use',
  },
  { method: 'GET', path: '/api/music/song-show', permission: 'music.use' },
  {
    method: 'POST',
    path: /^\/api\/music\/song-show\/(show|stop)$/,
    permission: 'control_room.control',
  },
]
