import { allowedInSession } from './allowedInSession'
import { loadMixingTools } from './loadMixingTools'
import type { MixingTool, ToolCaller } from './types'
import type { Permission } from '../../users'

/** The tools a caller sees: those its permissions allow, and in a proposals-only session only those that write to no mixer. */
export async function toolsFor(
  caller: ToolCaller,
  permissions: readonly Permission[],
): Promise<MixingTool[]> {
  return (await loadMixingTools()).filter(
    (tool) =>
      permissions.includes(tool.permission) && allowedInSession(tool, caller),
  )
}
