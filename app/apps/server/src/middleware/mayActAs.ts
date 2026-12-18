import { holdsPermission } from './permissions'
import type { RequestContext } from './types'
import { getUserById } from '../service/users'

/**
 * Whether the caller may sign others in as the user (an access link, a
 * device's join link): as themselves, or as someone who holds no
 * permission the caller lacks, so a link never lifts anyone above who made
 * it; as a super admin only when a super admin. An unknown user is left to
 * the create to refuse.
 */
export function mayActAs(
  caller: RequestContext | null,
  userId: number,
): boolean {
  const user = getUserById(userId)
  if (!user || caller?.authType === 'app') return true
  if (caller?.userId === userId) return true
  if (user.isSuperAdmin) {
    return getUserById(caller?.userId ?? -1)?.isSuperAdmin === true
  }
  return user.permissions.every((permission) =>
    holdsPermission(caller, permission),
  )
}
