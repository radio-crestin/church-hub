import type { MemoryTarget } from './types'

/**
 * Who read which memory: a person's changes since then reach the agent as a
 * notice on every tool result (AI Mixing's MemoryWatch). In memory: a restart
 * forgets it, as a new session would.
 */
export interface MemorySeen {
  /** The memory's revision when the agent read it. */
  revision: number
  getTool: string
  label: string
  target: MemoryTarget
}

/** Each memory's revision: one more for every change a person makes. */
export const memoryRevisions = new Map<string, number>()

/** By `memoryWatchKey(agent, target)`. */
export const memorySeen = new Map<string, MemorySeen>()

export const memoryKey = (target: MemoryTarget) =>
  `${target.scope}:${target.key}`

export const memoryWatchKey = (agent: string, target: MemoryTarget) =>
  `${agent}\u0000${memoryKey(target)}`
