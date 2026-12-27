/**
 * The first segment of every route of the app (src/routes) and of the web
 * app's own pages: never a church's address, though some look like one
 * (song-key, custom-page). The backend reserves them all as slugs;
 * churchhub-backend/test/reserved-slugs.test.ts keeps both lists whole.
 */
export const APP_ROUTE_SEGMENTS: ReadonlySet<string> = new Set([
  // The app's routes.
  'admin',
  'auth',
  'automations',
  'bible',
  'chat',
  'custom-page',
  'dashboard',
  'gallery',
  'live-translation',
  'livestream',
  'livestream-videos',
  'mixing',
  'monitor-badge',
  'music',
  'notifications',
  'present',
  'schedules',
  'screen',
  'settings',
  'share-screen',
  'signal',
  'song-key',
  'songs',
  // The web app's own pages.
  'join',
  // Google's return address (finishSignIn), and old links to it.
  'login',
  'song',
  'watch',
  's',
  'live',
  'videos',
  'embed',
])
