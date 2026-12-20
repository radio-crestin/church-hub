import { ADMINISTRATOR_PERMISSIONS } from './administratorPermissions'

/**
 * Whether a set of permissions makes an administrator (a superuser): every
 * permission the app has but a terminal's, which are granted one account at a
 * time, so they control everything, users included.
 */
export function isAdministrator(permissions: readonly string[]): boolean {
  return ADMINISTRATOR_PERMISSIONS.every((p) => permissions.includes(p))
}
