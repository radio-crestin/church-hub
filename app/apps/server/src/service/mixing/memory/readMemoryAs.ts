import { markMemoryRead } from './markMemoryRead'
import { readMemory } from './readMemory'
import type { MemorySource, MemoryView } from './types'
import type { ToolCaller } from '../mcp/types'

/** Reads a memory for whoever calls: an agent's read clears its change notice. */
export function readMemoryAs(
  caller: ToolCaller,
  source: MemorySource,
): MemoryView {
  const view = readMemory(source)
  markMemoryRead(caller, source)
  return view
}
