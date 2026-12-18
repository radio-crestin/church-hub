import { isAdministrator } from '@church-hub/permissions'

/** The account controls everything: the super admin, or every permission. */
export function controlsEverything(user: {
  isSuperAdmin: boolean
  permissions: readonly string[]
}): boolean {
  return user.isSuperAdmin || isAdministrator(user.permissions)
}
