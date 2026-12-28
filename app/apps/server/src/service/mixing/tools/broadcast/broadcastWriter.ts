import type { BroadcastWriter } from '../../broadcast/changes/types'
import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'

/** How a tool's caller writes to the broadcast mix: an agent as `ai`, a person as `operator`; a drag as one change. */
export function broadcastWriter(
  caller: ToolCaller,
  reason: string | null,
  gesture?: { id: string; end: boolean },
): BroadcastWriter {
  const { source, userId, agent, sessionId } = writerOf(caller, reason)
  return {
    source,
    reason,
    userId,
    agent: agent ?? null,
    sessionId: sessionId ?? null,
    ...(gesture && { gesture }),
  }
}
