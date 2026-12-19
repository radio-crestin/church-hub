import { ALL_PERMISSIONS } from './permissions'

/**
 * Whether a set of permissions makes an administrator (a superuser): every
 * permission the app has, so they control everything, users included.
 */
export function isAdministrator(permissions: readonly string[]): boolean {
  return ALL_PERMISSIONS.every((p) => permissions.includes(p))
}
