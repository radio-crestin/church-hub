import type { ToolCaller } from './types'
import type { Permission } from '../../users'
import { MixingPermissionError } from '../console/mixingErrors'

/** Refuses a call whose input needs more than the tool's own permission (removing, installing). */
export function requirePermission(
  caller: ToolCaller,
  permission: Permission,
  what: string,
): void {
  if (caller.permissions.includes(permission)) return
  throw new MixingPermissionError(`${what} needs the ${permission} permission`)
}
