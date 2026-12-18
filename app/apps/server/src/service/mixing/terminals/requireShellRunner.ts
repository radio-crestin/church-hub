import { canRunShell } from './canRunShell'
import { MixingPermissionError } from '../console/mixingErrors'
import type { ToolCaller } from '../mcp/types'

/** Refuses a caller who may not run a shell here (canRunShell): a 403. */
export function requireShellRunner(caller: ToolCaller, what: string): void {
  if (canRunShell(caller)) return
  throw new MixingPermissionError(
    `${what} runs a shell on this computer: only an administrator can`,
  )
}
