/**
 * All action-specific permissions in the system
 */
export type Permission =
  // Songs
  | 'songs.view'
  | 'songs.create'
  | 'songs.edit'
  | 'songs.delete'
  | 'songs.add_to_queue'
  | 'songs.present_now'
  // Song versions ("Versiuni ale cântării" — linked variants of the same
  // hymn, plus auto-suggested matches). Full view+CRUD set: admins can
  // grant each independently so an operator who can see a song doesn't
  // automatically see its variants, and vice versa.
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
  // Mixing (the sound console): read it, change its sound, choose which one
  | 'mixing.view'
  | 'mixing.control'
  | 'mixing.setup'
  // Terminals in Mixing: watch one read-only, or start agents and type
  | 'mixing.terminals_watch'
  | 'mixing.terminals_run'

/**
 * All available permissions as an array
 */
export const ALL_PERMISSIONS: Permission[] = [
  // Songs
  'songs.view',
  'songs.create',
  'songs.edit',
  'songs.delete',
  'songs.add_to_queue',
  'songs.present_now',
  // Song versions — full view+CRUD set, each granted independently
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
  // Mixing
  'mixing.view',
  'mixing.control',
  'mixing.setup',
  'mixing.terminals_watch',
  'mixing.terminals_run',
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
  control_room: ['control_room.view', 'control_room.control'] as Permission[],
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
  settings: ['settings.view', 'settings.edit'] as Permission[],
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
  mixing: [
    'mixing.view',
    'mixing.control',
    'mixing.setup',
    'mixing.terminals_watch',
    'mixing.terminals_run',
  ] as Permission[],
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

/**
 * A terminal runs a shell on this computer, so its permissions are granted on
 * purpose, one account at a time, and no role template includes them.
 */
const TERMINAL_PERMISSIONS: readonly Permission[] = [
  'mixing.terminals_watch',
  'mixing.terminals_run',
]

/**
 * Role templates with their default permissions
 */
export const ROLE_TEMPLATES: Record<RoleTemplate, Permission[]> = {
  admin: ALL_PERMISSIONS.filter(
    (permission) => !TERMINAL_PERMISSIONS.includes(permission),
  ),
  presenter: [
    'control_room.view',
    'control_room.control',
    'songs.view',
    'songs.add_to_queue',
    'songs.present_now',
    'queue.view',
    'queue.add',
    'queue.remove',
    'queue.reorder',
    'programs.view',
    'programs.import_to_queue',
    'displays.view',
  ],
  viewer: [
    'control_room.view',
    'songs.view',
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
    'songs.add_to_queue',
    'programs.view',
    'programs.import_to_queue',
    'control_room.view',
  ],
  song_key_only: ['song_key.view', 'song_key.edit', 'songs.view'],
}

/**
 * Role record from database
 */
export interface Role {
  id: number
  name: string
  is_system: number
  created_at: number
  updated_at: number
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

/**
 * User record from database
 */
export interface User {
  id: number
  name: string
  token: string
  token_hash: string
  is_active: number
  role_id: number | null
  last_used_at: number | null
  created_at: number
  updated_at: number
}

/**
 * User permission record from database
 */
export interface UserPermission {
  id: number
  user_id: number
  permission: string
  created_at: number
}

/**
 * User with permissions (API response format)
 */
export interface UserWithPermissions {
  id: number
  name: string
  token: string
  isActive: boolean
  isSuperAdmin: boolean
  /** Whether a login password is set (the hash itself is never exposed). */
  hasPassword: boolean
  /** The Google account the user signs in with on the web app, or null. */
  email: string | null
  roleId: number | null
  roleName: string | null
  lastUsedAt: number | null
  createdAt: number
  updatedAt: number
  permissions: Permission[]
}

/**
 * Minimal user info exposed publicly on the local login screen.
 * Never includes tokens, permissions, or password hashes.
 */
export interface LocalUser {
  id: number
  name: string
  isSuperAdmin: boolean
  hasPassword: boolean
  /** An account every install starts with (Public, Worship Team). */
  isDefaultAccount: boolean
  /** The linked Google email; only for callers who may see users. */
  email?: string | null
}

/**
 * Input for creating a new user
 */
export interface CreateUserInput {
  name: string
  roleId?: number
  permissions?: Permission[]
  /** Optional login password. Omitted/empty = passwordless user. */
  password?: string
  /** The Google account for the web app's sign-in; omitted/empty = none. */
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
 * Input for setting/clearing a user's login password.
 * `password: null` (or empty) removes the password.
 */
export interface SetPasswordInput {
  password: string | null
}

/**
 * Result of a database operation
 */
export interface OperationResult {
  success: boolean
  error?: string
}
