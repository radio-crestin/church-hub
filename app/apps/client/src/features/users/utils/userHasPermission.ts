import type { CurrentUser, PagePermission, Permission } from '../types'

/** Whether `user` holds `permission`, or any of several: the app's own token holds them all. */
export function userHasPermission(
  user: CurrentUser | null,
  permission: PagePermission | string,
): boolean {
  if (!user) return false
  if (user.isApp) return true
  const wanted = typeof permission === 'string' ? [permission] : permission
  return wanted.some((one) => user.permissions.includes(one as Permission))
}
