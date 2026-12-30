import { refuseCopiedSignIn } from './refuseCopiedSignIn'
import type { ToolCaller } from './types'
import { MixingPermissionError } from '../console/mixingErrors'

/**
 * Refuses a call that only an administrator in the app may make (one that
 * replaces Church Hub's data, like the backup routes' restore): a super
 * admin or the system token, never an agent.
 */
export function requireAdmin(caller: ToolCaller, what: string): void {
  refuseCopiedSignIn(caller, what)
  if (caller.kind === 'user' && caller.admin) return
  throw new MixingPermissionError(`Only an administrator can ${what}`)
}
