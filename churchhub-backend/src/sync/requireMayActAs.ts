import { ALL_PERMISSIONS, loadPermissions } from './loadPermissions'
import type { ChurchState } from './state/ChurchState'
import { SyncError } from './SyncError'
import type { SyncCaller } from './types'

/**
 * Refuses (403) a device for a user who may do more than the caller, as
 * the church PC does for its own links (mayActAs): a link never lifts
 * anyone above who made it, and only a super admin makes a super admin's.
 */
export function requireMayActAs(state: ChurchState, caller: SyncCaller, userId: string): void {
  const own = loadPermissions(state, caller)
  if (own === ALL_PERMISSIONS || caller.userId === userId) return
  const theirs = loadPermissions(state, { isServer: false, userId })
  // A user who is gone or deactivated: addDevice says so.
  if (theirs === null) return
  const allowed =
    theirs !== ALL_PERMISSIONS && [...theirs].every((permission) => own?.has(permission))
  if (!allowed) {
    throw new SyncError(403, 'forbidden', 'This user may do more than you')
  }
}
