/** Every screen of the installed app, in the order the round opens them. */
export interface Screen {
  id: string
  /** Its address; `{song}`, `{program}`… are filled from the church's data. */
  path: string
  /** What must be on it for it to count as open (default: its layout is still). */
  ready?: string
  /** What is pressed first to get to where someone types on it. */
  press?: string
  /** Where someone types on it; the first visible text field when `true`. */
  type?: string | true
  /** Words typed there. */
  words?: string
}

const testId = (id: string) => `[data-testid="${id}"]`

const settings = (ids: string[]): Screen[] =>
  ids.map((id) => ({ id: `settings/${id}`, path: `/settings/${id}` }))

export const SCREENS: Screen[] = [
  {
    id: 'songs',
    path: '/songs',
    type: true,
    words: 'Doamne ce mare',
  },
  { id: 'songs/song', path: '/songs/{song}' },
  {
    id: 'songs/edit',
    path: '/songs/{song}/edit',
    press: testId('song-editor-mode-text'),
    type: testId('song-text-input'),
  },
  { id: 'songs/discover', path: '/songs/discover', type: true },
  {
    id: 'bible',
    path: '/bible',
    ready: '[data-verse]',
    type: true,
    words: 'Ioan 3:16',
  },
  { id: 'schedules', path: '/schedules', type: true, words: 'Duminica' },
  {
    id: 'schedules/program',
    path: '/schedules/{program}',
    ready: testId('schedule-title-edit'),
  },
  { id: 'schedules/slide', path: '/schedules/{program}/slides/{slide}' },
  { id: 'present', path: '/present', ready: testId('control-room-queue') },
  { id: 'dashboard', path: '/dashboard' },
  { id: 'gallery', path: '/gallery', ready: testId('gallery-item') },
  {
    id: 'music',
    path: '/music',
    ready: testId('music-track-list'),
    type: true,
    words: 'track 12',
  },
  { id: 'song-key', path: '/song-key', ready: testId('song-key-list') },
  { id: 'livestream', path: '/livestream' },
  { id: 'live-translation', path: '/live-translation' },
  { id: 'mixing/service', path: '/mixing' },
  ...[
    'mixer',
    'console',
    'recordings',
    'rooms',
    'stream',
    'settings',
    'agents',
  ].map((view) => ({ id: `mixing/${view}`, path: `/mixing?view=${view}` })),
  { id: 'mixing/monitor', path: '/mixing?monitor=true' },
  { id: 'chat', path: '/chat', type: true, words: 'Pace tuturor' },
  { id: 'notifications', path: '/notifications' },
  { id: 'settings', path: '/settings' },
  ...settings([
    'about',
    'appearance',
    'backup',
    'bible',
    'bible/presenting',
    'bible/search',
    'bible/translations',
    'cloud',
    'connection',
    'developer',
    'developer/api',
    'developer/database',
    'developer/debugging',
    'kiosk',
    'livestream',
    'livestream/hls',
    'livestream/obs',
    'livestream/scenes',
    'livestream/source',
    'livestream/youtube',
    'logs',
    'midi',
    'mixing',
    'mixing/agents',
    'mixing/hearing',
    'mixing/layout',
    'mixing/memory',
    'mixing/python',
    'phones',
    'privacy',
    'profile',
    'screens',
    'shared-links',
    'shortcuts',
    'sidebar',
    'songs',
    'songs/get-songs',
    'songs/share-songs',
    'songs/song-search',
    'songs/your-songs',
    'themes',
    'updates',
    'users',
    'webhooks',
  ]),
  { id: 'settings/webhooks/one', path: '/settings/webhooks/{webhook}' },
  { id: 'share-screen', path: '/share-screen' },
]

/** The windows on the church's other displays, each opened on its own. */
export const DISPLAY_WINDOWS: Screen[] = [
  { id: 'window: projector', path: '/screen/{primary}' },
  { id: 'window: stage', path: '/screen/{stage}' },
  { id: 'window: livestream', path: '/screen/{livestream}' },
]
