import type { ToolCaller } from '../../mcp/types'
import { writerOf } from '../../mcp/writerOf'
import type { MixerWriter } from '../../mixers/changes/types'

/** How a tool's caller adds, changes or removes a mixer: an agent as `ai`, a person as `operator`. */
export function mixerWriter(
  caller: ToolCaller,
  reason: string | null = null,
): MixerWriter {
  const { source, userId, agent, sessionId } = writerOf(caller, reason)
  return {
    source,
    reason,
    userId,
    agent: agent ?? null,
    sessionId: sessionId ?? null,
  }
}
