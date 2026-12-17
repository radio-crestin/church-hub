import { useMixingTool } from './useMixingTool'
import type { MemoryScope, MemoryView } from '../memoryTypes'

const GET_TOOL: Record<MemoryScope, string> = {
  agent: 'agent_memory_get',
  device: 'device_memory_get',
  room: 'room_memory_get',
}

/** One memory: the agents', the chosen console's or the main room's. */
export function useMemory(scope: MemoryScope) {
  return useMixingTool<MemoryView>('memory', GET_TOOL[scope])
}
