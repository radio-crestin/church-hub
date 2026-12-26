/**
 * The namespaces the app's shell (sidebar, dialogs, every page's frame)
 * uses: i18n/config.ts loads them before the app mounts, and the build puts
 * each language's in one file (vite.config.ts). Only their own pages use
 * `music`, `liveTranslation` and `privacy`: they load with the page.
 */
export const SHELL_NAMESPACES = [
  'bible',
  'chat',
  'common',
  'countdown',
  'gallery',
  'livestream',
  'notifications',
  'onboarding',
  'presentation',
  'releaseNotes',
  'schedules',
  'settings',
  'sidebar',
  'songDiscovery',
  'songHistory',
  'songKey',
  'songLibrary',
  'songs',
  'users',
]
