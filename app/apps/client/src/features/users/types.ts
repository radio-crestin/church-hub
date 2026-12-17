/**
 * Built-in permissions in the system
 */
export type BuiltInPermission =
  // Songs
  | 'songs.view'
  | 'songs.create'
  | 'songs.edit'
  | 'songs.delete'
  | 'songs.add_to_queue'
  | 'songs.present_now'
  // Song versions ("Versiuni ale cântării" — linked variants + auto-suggestions)
  | 'song_versions.view'
  | 'song_versions.create'
  | 'song_versions.edit'
  | 'song_versions.delete'
  // Bible
  | 'bible.view'
  | 'bible.import'
  | 'bible.delete'
  | 'bible.add_to_queue'
  | 'bible.present_now'
  // Control Room
  | 'control_room.view'
  | 'control_room.control'
  | 'control_room.propose'
  // Programs/Schedules
  | 'programs.view'
  | 'programs.create'
  | 'programs.edit'
  | 'programs.delete'
  | 'programs.import_to_queue'
  // Queue
  | 'queue.view'
  | 'queue.add'
  | 'queue.remove'
  | 'queue.reorder'
  | 'queue.clear'
  // Settings
  | 'settings.view'
  | 'settings.edit'
  | 'settings.edit_appearance'
  // Displays
  | 'displays.view'
  | 'displays.create'
  | 'displays.edit'
  | 'displays.delete'
  // Users
  | 'users.view'
  | 'users.create'
  | 'users.edit'
  | 'users.delete'
  // Song Key Configuration
  | 'song_key.view'
  | 'song_key.edit'
  // Application Logs (view the local log files / clear them)
  | 'logs.view'
  | 'logs.clear'
  // Messages: the chat between the worship team and the control room
  | 'chat.use'
  | 'chat.manage'
  // Mixing (the sound console): open it and change its sound; choose which one
  | 'mixing.use'
  | 'mixing.setup'
  // Pages with one permission each: opening the page and using its controls
  | 'music.use'
  | 'livestream.use'
  | 'live_translation.use'

/**
 * Dynamic permission for custom pages
 * Format: custom_page.{pageId}.view
 */
export type CustomPagePermission = `custom_page.${string}.view`

/**
 * All permissions including built-in and dynamic
 */
export type Permission = BuiltInPermission | CustomPagePermission

/**
 * Check if a permission string is a custom page permission
 */
export function isCustomPagePermission(
  permission: string,
): permission is CustomPagePermission {
  return permission.startsWith('custom_page.') && permission.endsWith('.view')
}

/**
 * All built-in permissions as an array (used for admin check)
 */
export const ALL_PERMISSIONS: BuiltInPermission[] = [
  // Songs
  'songs.view',
  'songs.create',
  'songs.edit',
  'songs.delete',
  'songs.add_to_queue',
  'songs.present_now',
  // Song versions
  'song_versions.view',
  'song_versions.create',
  'song_versions.edit',
  'song_versions.delete',
  // Bible
  'bible.view',
  'bible.import',
  'bible.delete',
  'bible.add_to_queue',
  'bible.present_now',
  // Control Room
  'control_room.view',
  'control_room.control',
  'control_room.propose',
  // Programs
  'programs.view',
  'programs.create',
  'programs.edit',
  'programs.delete',
  'programs.import_to_queue',
  // Queue
  'queue.view',
  'queue.add',
  'queue.remove',
  'queue.reorder',
  'queue.clear',
  // Settings
  'settings.view',
  'settings.edit',
  'settings.edit_appearance',
  // Displays
  'displays.view',
  'displays.create',
  'displays.edit',
  'displays.delete',
  // Users
  'users.view',
  'users.create',
  'users.edit',
  'users.delete',
  // Song Key Configuration
  'song_key.view',
  'song_key.edit',
  // Application Logs
  'logs.view',
  'logs.clear',
  // Messages
  'chat.use',
  'chat.manage',
  // Mixing
  'mixing.use',
  'mixing.setup',
  // Pages
  'music.use',
  'livestream.use',
  'live_translation.use',
]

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
  ] as Permission[],
  song_versions: [
    'song_versions.view',
    'song_versions.create',
    'song_versions.edit',
    'song_versions.delete',
  ] as Permission[],
  bible: [
    'bible.view',
    'bible.import',
    'bible.delete',
    'bible.add_to_queue',
    'bible.present_now',
  ] as Permission[],
  control_room: [
    'control_room.view',
    'control_room.control',
    'control_room.propose',
  ] as Permission[],
  programs: [
    'programs.view',
    'programs.create',
    'programs.edit',
    'programs.delete',
    'programs.import_to_queue',
  ] as Permission[],
  queue: [
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'queue.clear',
  ] as Permission[],
  settings: [
    'settings.view',
    'settings.edit',
    'settings.edit_appearance',
  ] as Permission[],
  displays: [
    'displays.view',
    'displays.create',
    'displays.edit',
    'displays.delete',
  ] as Permission[],
  users: [
    'users.view',
    'users.create',
    'users.edit',
    'users.delete',
  ] as Permission[],
  song_key: ['song_key.view', 'song_key.edit'] as Permission[],
  logs: ['logs.view', 'logs.clear'] as Permission[],
  chat: ['chat.use', 'chat.manage'] as Permission[],
  mixing: ['mixing.use', 'mixing.setup'] as Permission[],
  music: ['music.use'] as Permission[],
  livestream: ['livestream.use'] as Permission[],
  live_translation: ['live_translation.use'] as Permission[],
} as const

export type PermissionGroup = keyof typeof PERMISSION_GROUPS

/**
 * Role template names
 */
export type RoleTemplate =
  | 'admin'
  | 'presenter'
  | 'viewer'
  | 'queue_manager'
  | 'song_key_only'
  | 'public'
  | 'worship_team'

/**
 * Role templates with their default permissions
 */
export const ROLE_TEMPLATES: Record<RoleTemplate, Permission[]> = {
  admin: ALL_PERMISSIONS,
  presenter: [
    'control_room.view',
    'control_room.control',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'songs.present_now',
    'bible.view',
    'bible.add_to_queue',
    'bible.present_now',
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'programs.view',
    'programs.import_to_queue',
    'displays.view',
    'chat.use',
    'music.use',
    'livestream.use',
  ],
  viewer: [
    'control_room.view',
    'songs.view',
    'song_versions.view',
    'bible.view',
    'programs.view',
    'queue.view',
    'displays.view',
  ],
  queue_manager: [
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'queue.clear',
    'songs.view',
    'song_versions.view',
    'songs.add_to_queue',
    'programs.view',
    'programs.import_to_queue',
    'control_room.view',
  ],
  song_key_only: ['song_key.view', 'song_key.edit'],
  // The default accounts' (service/users/defaultAccounts on the server).
  public: ['songs.view', 'bible.view'],
  worship_team: [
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
export type DefaultAccountKey = 'public' | 'worship_team'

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
}
