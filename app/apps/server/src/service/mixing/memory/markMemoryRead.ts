import { agentMarkName } from './agentMarkName'
import {
  memoryKey,
  memoryRevisions,
  memorySeen,
  memoryWatchKey,
} from './memoryWatch'
import type { MemorySource } from './types'
import type { ToolCaller } from '../mcp/types'

/** The agent read this memory as it is now: no notice until a person changes it again. */
export function markMemoryRead(caller: ToolCaller, source: MemorySource): void {
  if (caller.kind !== 'agent') return
  memorySeen.set(memoryWatchKey(agentMarkName(caller.agent), source.target), {
    revision: memoryRevisions.get(memoryKey(source.target)) ?? 0,
    getTool: source.getTool,
    label: source.label,
    target: source.target,
  })
}
