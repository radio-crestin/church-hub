import { MixingPermissionError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'

/** Refuses what only an administrator may do: running other companies' code, downloads onto this PC. */
export function requireAdmin(caller: ToolCaller, what: string): void {
  if (caller.kind === 'user' && caller.admin) return
  throw new MixingPermissionError(
    `Only an administrator can ${what}: ask them to do it in Church Hub.`,
  )
}
