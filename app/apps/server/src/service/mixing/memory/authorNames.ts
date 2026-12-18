import { agentMarkName } from './agentMarkName'
import { UNNAMED_AGENT } from './memoryText'
import type { MemoryRow } from './types'

/** The names a row's author mark may carry in this memory: "user", and every agent that wrote in it. */
export function authorNames(
  rows: MemoryRow[],
  agent: string | null = null,
): string[] {
  const agents = rows
    .filter((row) => row.author === 'agent')
    .map((row) => agentMarkName(row.agent))
  return [...new Set(['user', UNNAMED_AGENT, agentMarkName(agent), ...agents])]
}
