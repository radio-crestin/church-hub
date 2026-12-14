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
 * Songs, the Bible and the presentations, read only, and the chat with the
 * control room. A permission added here later also goes in
 * ADDED_PERMISSIONS (db/migrations/grant-default-account-permissions).
 */
export const WORSHIP_TEAM_ACCOUNT: DefaultAccount = {
  key: 'worship_team',
  uuid: '776f7273686970000000000000000001',
  permissions: ['songs.view', 'bible.view', 'programs.view', 'chat.use'],
}

export const DEFAULT_ACCOUNTS: readonly DefaultAccount[] = [
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
]
