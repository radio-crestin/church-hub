import type { ToolCaller } from './types'
import type { MixerRef } from '../mixers/types'
import type { MixWriter } from '../tools/types'

/**
 * How a tool's caller writes to the console: an agent as `ai` (the safety
 * rules apply, the agent named in the change log), a person as `operator`;
 * `mixer`: the one the call named (the chosen console when omitted).
 */
export function writerOf(
  caller: ToolCaller,
  reason: string | null,
  mixer?: MixerRef,
): MixWriter {
  const named = mixer ? { mixer } : {}
  return caller.kind === 'agent'
    ? {
        source: 'ai',
        reason,
        userId: caller.userId,
        agent: caller.agent,
        ...named,
      }
    : { source: 'operator', reason, userId: caller.userId, ...named }
}
