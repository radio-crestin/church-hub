import { allowedInSession } from './allowedInSession'
import { MIXING_TOOLS } from './mixingTools'
import type { MixingTool, ToolCaller } from './types'
import type { Permission } from '../../users'

/** The tools a caller sees: those its permissions allow, and in a proposals-only session only those that write to no mixer. */
export function toolsFor(
  caller: ToolCaller,
  permissions: readonly Permission[],
): MixingTool[] {
  return MIXING_TOOLS.filter(
    (tool) =>
      permissions.includes(tool.permission) && allowedInSession(tool, caller),
  )
}
