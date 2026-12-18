import type { RowAuthor } from './types'
import type { ToolCaller } from '../mcp/types'

/** Who writes a row: the agent by its name, or a person. */
export function rowAuthorOf(caller: ToolCaller): RowAuthor {
  return caller.kind === 'agent'
    ? { author: 'agent', agent: caller.agent }
    : { author: 'user', agent: null }
}
