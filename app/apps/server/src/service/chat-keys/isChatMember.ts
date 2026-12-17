import type { UserWithPermissions } from '../users'

/**
 * Whether a user may hold the church's chat keys: an active user who may
 * chat (`chat.use`), or a super admin, who holds every permission.
 */
export function isChatMember(
  user: Pick<UserWithPermissions, 'isActive' | 'isSuperAdmin' | 'permissions'>,
): boolean {
  return (
    user.isActive &&
    (user.isSuperAdmin || user.permissions.includes('chat.use'))
  )
}
