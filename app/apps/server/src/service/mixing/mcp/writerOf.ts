import type { ToolCaller } from './types'
import type { MixWriter } from '../tools/types'

/**
 * How a tool's caller writes to the console: an agent as `ai` (the safety
 * rules apply, the agent named in the change log), a person as `operator`.
 */
export function writerOf(caller: ToolCaller, reason: string | null): MixWriter {
  return caller.kind === 'agent'
    ? { source: 'ai', reason, userId: caller.userId, agent: caller.agent }
    : { source: 'operator', reason, userId: caller.userId }
}
