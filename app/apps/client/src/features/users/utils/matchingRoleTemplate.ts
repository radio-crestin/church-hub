import { type Permission, ROLE_TEMPLATES, type RoleTemplate } from '../types'

/** The role template whose permissions are exactly these, if any. */
export function matchingRoleTemplate(
  permissions: readonly Permission[],
): RoleTemplate | null {
  for (const [role, rolePermissions] of Object.entries(ROLE_TEMPLATES)) {
    if (
      rolePermissions.length === permissions.length &&
      rolePermissions.every((permission) => permissions.includes(permission))
    ) {
      return role as RoleTemplate
    }
  }
  return null
}
