import { refuseCopiedSignIn } from './refuseCopiedSignIn'
import type { ToolCaller } from './types'
import { MixingPermissionError } from '../console/mixingErrors'

/** Refuses a call that reaches into this computer (its files) unless an administrator or an agent on this computer makes it. */
export function requireAdminOrLocalAgent(
  caller: ToolCaller,
  what: string,
): void {
  refuseCopiedSignIn(caller, what)
  if (caller.admin || caller.localAgent) return
  throw new MixingPermissionError(
    `Only an administrator or an agent on this computer can ${what}`,
  )
}
