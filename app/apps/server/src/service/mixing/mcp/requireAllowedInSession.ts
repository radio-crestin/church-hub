import { allowedInSession } from './allowedInSession'
import type { MixingTool, ToolCaller } from './types'
import { MixingPermissionError } from '../console/mixingErrors'

/** Refuses a tool a proposals-only session may not use: it proposes (proposal_save), and never writes to a mixer. */
export function requireAllowedInSession(
  tool: MixingTool,
  caller: ToolCaller,
): void {
  if (allowedInSession(tool, caller)) return
  throw new MixingPermissionError(
    `${tool.name} is refused here: the person approves each change in this session, and it could change a mixer. Propose the change with proposal_save; the person applies it.`,
  )
}
