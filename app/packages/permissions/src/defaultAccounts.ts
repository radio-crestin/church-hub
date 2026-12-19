import type { BuiltInPermission } from './permissions'

/**
 * An account every desktop app starts with (the server's
 * db/migrations/seed-default-accounts), passwordless, for the
 * congregation's phones and links.
 */
export interface DefaultAccount {
  /** Its seedOnce item, role template and i18n name (users:defaultAccounts). */
  key: 'public' | 'worship_team' | 'worship_team_lead'
  /**
   * Its sync uuid, the same on every install (its key in hex), so a
   * church's devices share one account instead of each adding its own.
   */
  uuid: string
  permissions: readonly BuiltInPermission[]
}

/** Songs and the Bible, read only. */
export const PUBLIC_ACCOUNT: DefaultAccount = {
  key: 'public',
  uuid: '7075626c696300000000000000000001',
  permissions: ['songs.view', 'bible.view'],
}

/**
 * What both worship team accounts have: songs and the Bible, read only;
 * the screens, to follow them (the live preview, the control room, any
 * screen opened full screen on their own device); the chat with the control
 * room, and proposing a song or a verse to it; the music, the livestream,
 * the live translation and the mixing of the church's computer.
 */
const WORSHIP_TEAM_BASE: readonly BuiltInPermission[] = [
  'songs.view',
  'bible.view',
  'programs.view',
  'control_room.view',
  'displays.view',
  'chat.use',
  'control_room.propose',
  'music.use',
  'livestream.use',
  'live_translation.use',
  'mixing.view',
  'mixing.control',
]

/**
 * The worship team's own: presentations read only, with changes proposed
 * to them for a lead or an admin to approve. A permission added here later
 * also goes in the server's ADDED_PERMISSIONS
 * (db/migrations/grant-default-account-permissions), one taken away in its
 * REMOVED_PERMISSIONS (revoke-default-account-permissions).
 */
export const WORSHIP_TEAM_ACCOUNT: DefaultAccount = {
  key: 'worship_team',
  uuid: '776f7273686970000000000000000001',
  permissions: [...WORSHIP_TEAM_BASE, 'programs.propose'],
}

/**
 * The worship team's lead: makes and fills in presentations (not delete
 * them), and approves or rejects the changes the team proposes.
 */
export const WORSHIP_TEAM_LEAD_ACCOUNT: DefaultAccount = {
  key: 'worship_team_lead',
  uuid: '776f72736869706c6561640000000001',
  permissions: [
    ...WORSHIP_TEAM_BASE,
    'programs.create',
    'programs.edit',
    'programs.approve',
  ],
}

export const DEFAULT_ACCOUNTS: readonly DefaultAccount[] = [
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
  WORSHIP_TEAM_LEAD_ACCOUNT,
]
