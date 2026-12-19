import type { MixingTool, ToolCaller } from './types'

/** Whether the caller's session may use a tool: a proposals-only session only reads, and calls those that write to no mixer. */
export const allowedInSession = (tool: MixingTool, caller: ToolCaller) =>
  !caller.review || tool.readOnly === true || tool.review === true
