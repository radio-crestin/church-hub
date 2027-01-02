import { onServerChange } from '../features/app-runtime/service/serverChange'
import type { CurrentUser, Permission } from '../features/users/types'
import { userHasPermission } from '../features/users/utils/userHasPermission'

let signedInUser: CurrentUser | null = null

/** Kept by PermissionsProvider each time it learns who is signed in. */
export function rememberSignedInUser(user: CurrentUser | null): void {
  signedInUser = user
}
onServerChange({ forget: () => rememberSignedInUser(null) })

/**
 * For code outside React (a page's route loader): whether the signed-in user
 * holds `permission`, as PermissionsProvider knows it. No while it doesn't yet.
 */
export function signedInUserHas(permission: Permission): boolean {
  return userHasPermission(signedInUser, permission)
}
