import { emailOf } from './applyAccessChange'
import type { ChurchState } from './state/ChurchState'
import { SyncError } from './SyncError'
import type { ChangeInput, SyncCaller } from './types'

/**
 * A device a Church Hub super admin opened may change users, but never
 * give one a new web sign-in email (or a new user one): that email would
 * open the church on the web as a plain member long after the admin's
 * device expired or the account left the allowlist. Taking an email off
 * stays allowed. 403 admin_device, naming the refused users.
 */
export function checkAdminDeviceChanges(
  changes: ChangeInput[],
  state: ChurchState,
  caller: SyncCaller
): void {
  if (!caller.admin) return
  const current = new Map(state.users.map((user) => [user.id, user.email ?? null]))
  const refused = changes.filter((change) => {
    if (change.type !== 'user' || change.op !== 'upsert') return false
    const email = emailOf(change.data?.email)
    return email !== null && email !== current.get(change.uuid)
  })
  if (refused.length > 0) {
    throw new SyncError(
      403,
      'admin_device',
      'A Church Hub admin’s device can’t set a user’s sign-in email',
      { rejected: refused.map((change) => ({ type: change.type, uuid: change.uuid })) }
    )
  }
}
