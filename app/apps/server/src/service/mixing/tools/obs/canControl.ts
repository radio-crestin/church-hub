import type { ToolCaller } from '../../mcp/types'

/** The caller may run a sync test (and so see its flash page's token). */
export const canControl = (caller: ToolCaller): boolean =>
  caller.permissions.includes('mixing.control')
