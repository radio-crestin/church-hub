import { agentMarkName } from './agentMarkName'
import {
  memoryKey,
  memoryRevisions,
  memorySeen,
  memoryWatchKey,
} from './memoryWatch'
import type { MemoryTarget } from './types'
import type { ToolCaller } from '../mcp/types'

/** A person changed this memory since the agent last read it. */
export function memoryChangedFor(
  caller: ToolCaller,
  target: MemoryTarget,
): boolean {
  const seen = memorySeen.get(
    memoryWatchKey(agentMarkName(caller.agent), target),
  )
  return Boolean(
    seen && seen.revision !== (memoryRevisions.get(memoryKey(target)) ?? 0),
  )
}
