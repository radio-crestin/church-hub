import type { ToolCaller } from '../../mcp/types'

/** One run per caller: its Church Hub session, else the agent's name, or `user:<id>` for a person. */
export function runKey(caller: ToolCaller): string {
  if (caller.sessionId) return `session:${caller.sessionId}`
  if (caller.kind === 'agent') return caller.agent ?? 'agent'
  return `user:${caller.userId ?? 'unknown'}`
}
