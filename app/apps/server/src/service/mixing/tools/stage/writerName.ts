import type { ToolCaller } from '../../mcp/types'

/** Who wrote a dated note line: the agent's name, or "user". */
export function writerName(caller: ToolCaller): string {
  return caller.kind === 'agent' ? (caller.agent ?? 'agent') : 'user'
}
