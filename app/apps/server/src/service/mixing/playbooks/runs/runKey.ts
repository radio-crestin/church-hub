import type { ToolCaller } from '../../mcp/types'

/** One run per caller: the agent's name, or `user:<id>` for a person. */
export function runKey(caller: ToolCaller): string {
  if (caller.kind === 'agent') return caller.agent ?? 'agent'
  return `user:${caller.userId ?? 'unknown'}`
}
