import { agentMarkName } from './agentMarkName'
import { memoryChangedFor } from './memoryChangedFor'
import { memorySeen } from './memoryWatch'
import type { ToolCaller } from '../mcp/types'

/**
 * What to add to every tool result of an agent: each memory a person changed
 * since the agent read it, until it reads it again. Empty for people.
 */
export function memoryNotices(caller: ToolCaller): string[] {
  if (caller.kind !== 'agent') return []
  const prefix = `${agentMarkName(caller.agent)}\u0000`
  return [...memorySeen.entries()]
    .filter(
      ([key, seen]) =>
        key.startsWith(prefix) && memoryChangedFor(caller, seen.target),
    )
    .map(
      ([, seen]) =>
        `⚠ The user changed the ${seen.label} since you read it. Call ${seen.getTool} and follow it before you go on: their edits win over what you remembered.`,
    )
}
