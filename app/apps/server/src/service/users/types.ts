import type { BuiltInPermission, DefaultAccount } from '@church-hub/permissions'

export { ALL_PERMISSIONS } from '@church-hub/permissions'

/** A permission the server checks (the shared @church-hub/permissions list). */
export type Permission = BuiltInPermission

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
  /** The default account it is (@church-hub/permissions), or null. */
  defaultAccount: DefaultAccount['key'] | null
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
  /** An account every install starts with (Public, Worship team, Worship team lead). */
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
