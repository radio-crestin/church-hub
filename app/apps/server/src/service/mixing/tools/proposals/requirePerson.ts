import { MixingPermissionError } from '../../console/mixingErrors'
import type { ToolCaller } from '../../mcp/types'

/** Only the person at Church Hub decides a proposal: an agent waits for their answer (proposal_list). */
export function requirePerson(caller: ToolCaller): void {
  if (caller.kind === 'agent') {
    throw new MixingPermissionError(
      'Only the person at Church Hub applies or dismisses a proposal: wait for their answer with proposal_list.',
    )
  }
}
