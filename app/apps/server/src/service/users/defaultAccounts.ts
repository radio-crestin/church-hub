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
  /**
   * Those of `permissions` an update added after the account first shipped:
   * an install that already has the account gets each once
   * (seed-default-accounts); one the church took away later stays away.
   */
  grantedLater?: readonly Permission[]
}

/** Songs and the Bible, read only. */
export const PUBLIC_ACCOUNT: DefaultAccount = {
  key: 'public',
  uuid: '7075626c696300000000000000000001',
  permissions: ['songs.view', 'bible.view'],
}

/**
 * Songs, the Bible and the presentations, read only; proposing a song or a
 * verse to the control room.
 */
export const WORSHIP_TEAM_ACCOUNT: DefaultAccount = {
  key: 'worship_team',
  uuid: '776f7273686970000000000000000001',
  permissions: [
    'songs.view',
    'bible.view',
    'programs.view',
    'control_room.propose',
  ],
  grantedLater: ['control_room.propose'],
}

export const DEFAULT_ACCOUNTS: readonly DefaultAccount[] = [
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
]
