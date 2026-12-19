import { agentMemorySource } from './agentMemorySource'
import { deviceMemorySource } from './deviceMemorySource'
import { roomMemorySource } from './roomMemorySource'
import type { MemoryScope, MemorySource } from './types'

/** The memory a tool names by scope: the agent's, a console's (deviceId) or a room's (roomId). */
export function memorySourceOf(
  scope: MemoryScope,
  ids: { deviceId?: string; roomId?: string },
): MemorySource {
  if (scope === 'agent') return agentMemorySource()
  if (scope === 'device') return deviceMemorySource(ids.deviceId)
  return roomMemorySource(ids.roomId)
}
