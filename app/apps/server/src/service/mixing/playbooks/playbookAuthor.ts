import type { PlaybookAuthor } from './types'
import type { ToolCaller } from '../mcp/types'

/** Who writes, as a playbook stores it: an agent by name, or a person. */
export function playbookAuthor(caller: ToolCaller): PlaybookAuthor {
  return {
    kind: caller.kind,
    agent: caller.kind === 'agent' ? caller.agent : null,
  }
}
