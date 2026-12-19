import type { CurrentUser, Permission } from '../types'

/** Whether `user` holds `permission`: the app's own token holds them all. */
export function userHasPermission(
  user: CurrentUser | null,
  permission: Permission | string,
): boolean {
  if (!user) return false
  return user.isApp || user.permissions.includes(permission as Permission)
}
