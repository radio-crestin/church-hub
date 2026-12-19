import { allowedInSession } from './allowedInSession'
import type { MixingTool, ToolCaller } from './types'
import { MixingPermissionError } from '../console/mixingErrors'

/** Refuses a tool a Mix review session may not use: it proposes (proposal_save), and never writes to a mixer. */
export function requireAllowedInSession(
  tool: MixingTool,
  caller: ToolCaller,
): void {
  if (allowedInSession(tool, caller)) return
  throw new MixingPermissionError(
    `${tool.name} is refused in a Mix review session: it could change a mixer. Propose the change with proposal_save; the person applies it.`,
  )
}
