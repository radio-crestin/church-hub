import type { ToolCaller } from './types'
import type { MixerRef } from '../mixers/types'
import type { ToolWriter } from '../tools/types'

/**
 * How a tool's caller writes to the console: an agent as `ai` (the safety
 * rules apply, the agent named in the change log), a person as `operator`;
 * `mixer`: the one the call named (the chosen console when omitted). The
 * caller's permissions go with it: they decide a write to the console's setup.
 */
export function writerOf(
  caller: ToolCaller,
  reason: string | null,
  mixer?: MixerRef,
): ToolWriter {
  const named = { permissions: caller.permissions, ...(mixer && { mixer }) }
  return caller.kind === 'agent'
    ? {
        source: 'ai',
        reason,
        userId: caller.userId,
        agent: caller.agent,
        sessionId: caller.sessionId ?? null,
        ...named,
      }
    : { source: 'operator', reason, userId: caller.userId, ...named }
}
