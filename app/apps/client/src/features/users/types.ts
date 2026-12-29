import type { BuiltInPermission, DefaultAccount } from '@church-hub/permissions'

export {
  ALL_PERMISSIONS,
  type BuiltInPermission,
  ROLE_TEMPLATES,
  type RoleTemplate,
} from '@church-hub/permissions'

/**
 * Dynamic permission for custom pages
 * Format: custom_page.{pageId}.view
 */
export type CustomPagePermission = `custom_page.${string}.view`

/**
 * All permissions including built-in and dynamic
 */
export type Permission = BuiltInPermission | CustomPagePermission

/** What opens a page: one permission, or any of several. */
export type PagePermission = Permission | readonly Permission[]

/**
 * Check if a permission string is a custom page permission
 */
export function isCustomPagePermission(
  permission: string,
): permission is CustomPagePermission {
  return permission.startsWith('custom_page.') && permission.endsWith('.view')
}

/**
 * Permission groups for UI organization
 */
export const PERMISSION_GROUPS = {
  songs: [
    'songs.view',
    'songs.create',
    'songs.edit',
    'songs.delete',
    'songs.add_to_queue',
    'songs.present_now',
  ],
  song_versions: [
    'song_versions.view',
    'song_versions.create',
    'song_versions.edit',
    'song_versions.delete',
  ],
  bible: [
    'bible.view',
    'bible.import',
    'bible.delete',
    'bible.add_to_queue',
    'bible.present_now',
  ],
  control_room: [
    'control_room.view',
    'control_room.control',
    'control_room.propose',
  ],
  programs: [
    'programs.view',
    'programs.create',
    'programs.edit',
    'programs.delete',
    'programs.import_to_queue',
    'programs.propose',
    'programs.approve',
  ],
  queue: [
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'queue.clear',
  ],
  settings: ['settings.view', 'settings.edit', 'settings.edit_appearance'],
  displays: [
    'displays.view',
    'displays.create',
    'displays.edit',
    'displays.delete',
  ],
  users: ['users.view', 'users.create', 'users.edit', 'users.delete'],
  song_key: ['song_key.view', 'song_key.edit'],
  logs: ['logs.view', 'logs.clear'],
  chat: ['chat.use', 'chat.manage'],
  mixing: [
    'mixing.view',
    'mixing.control',
    'mixing.setup',
    'mixing.terminals_watch',
    'mixing.terminals_run',
  ],
  music: ['music.use'],
  livestream: ['livestream.use'],
  live_translation: ['live_translation.use'],
} satisfies Record<string, BuiltInPermission[]>

export type PermissionGroup = keyof typeof PERMISSION_GROUPS

/**
 * Role with permissions (API response format)
 */
export interface RoleWithPermissions {
  id: number
  name: string
  isSystem: boolean
  permissions: Permission[]
  createdAt: number
  updatedAt: number
}

/** The accounts every desktop app starts with, for phones and links. */
export type DefaultAccountKey = DefaultAccount['key']

/**
 * User with permissions (API response format)
 */
export interface UserWithPermissions {
  id: number
  name: string
  /** The Google account the user signs in with on the web app, or null. */
  email: string | null
  token: string
  isActive: boolean
  isSuperAdmin: boolean
  /** Whether a login password is set (the hash is never exposed). */
  hasPassword: boolean
  roleId: number | null
  roleName: string | null
  /** The default account it is, the same on every install, or null. */
  defaultAccount: DefaultAccountKey | null
  lastUsedAt: number | null
  createdAt: number
  updatedAt: number
  permissions: Permission[]
}

/**
 * Minimal user info shown on the local login screen.
 */
export interface LocalUser {
  id: number
  name: string
  isSuperAdmin: boolean
  hasPassword: boolean
  /** An account every install starts with (Public, Worship Team). */
  isDefaultAccount: boolean
  /** The linked Google email; sent only to callers who may see users. */
  email?: string | null
}

/**
 * Input for creating a new user
 */
export interface CreateUserInput {
  name: string
  roleId?: number
  permissions?: Permission[]
  /** Optional login password (omit/empty for a passwordless user). */
  password?: string
  /** The Google account for the web app's sign-in. */
  email?: string | null
}

/**
 * Result of creating a user (includes plaintext token)
 */
export interface CreateUserResult {
  user: UserWithPermissions
  token: string
}

/**
 * Input for updating a user
 */
export interface UpdateUserInput {
  name?: string
  isActive?: boolean
  roleId?: number | null
  /** The Google account for the web app's sign-in; null/empty clears it. */
  email?: string | null
}

/**
 * Current user's auth info from /api/auth/me
 */
export interface CurrentUser {
  id: number
  name: string
  /** The user's own linked Google email (absent for the system token). */
  email?: string | null
  permissions: Permission[]
  isApp: boolean
  /**
   * This device signed in by what others may have copied (an older code, a
   * password): it opens no terminal and manages no people or codes until it
   * comes by a new code (docs/direct-link.md).
   */
  needsNewCode?: boolean
}
