import type { Permission } from './types'

/**
 * An account every desktop app starts with (db/migrations/seed-default-
 * accounts), passwordless, for the congregation's phones and links.
 */
export interface DefaultAccount {
  /** Its seedOnce item, role template and i18n name (users:defaultAccounts). */
  key: 'public' | 'worship_team'
  /**
   * Its sync uuid, the same on every install (its key in hex), so a
   * church's devices share one account instead of each adding its own.
   */
  uuid: string
  permissions: readonly Permission[]
}

/** Songs and the Bible, read only. */
export const PUBLIC_ACCOUNT: DefaultAccount = {
  key: 'public',
  uuid: '7075626c696300000000000000000001',
  permissions: ['songs.view', 'bible.view'],
}

/**
 * Songs and the Bible, read only; presentations they make and fill in
 * (not delete); the screens, to
 * follow them (the live preview, the control room, any screen opened full
 * screen on their own device); the chat with the control room, and
 * proposing a song or a verse to it; the music, the livestream, the live
 * translation and the mixing of the church's computer. A permission added
 * here later also goes in ADDED_PERMISSIONS
 * (db/migrations/grant-default-account-permissions).
 */
export const WORSHIP_TEAM_ACCOUNT: DefaultAccount = {
  key: 'worship_team',
  uuid: '776f7273686970000000000000000001',
  permissions: [
    'songs.view',
    'bible.view',
    'programs.view',
    'programs.create',
    'programs.edit',
    'control_room.view',
    'displays.view',
    'chat.use',
    'control_room.propose',
    'music.use',
    'livestream.use',
    'live_translation.use',
    'mixing.use',
  ],
}

export const DEFAULT_ACCOUNTS: readonly DefaultAccount[] = [
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
]
