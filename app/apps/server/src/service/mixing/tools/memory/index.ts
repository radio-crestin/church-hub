import { agentMemoryAddObservationTool } from './agentMemoryAddObservation'
import { agentMemoryGetTool } from './agentMemoryGet'
import { deviceMemoryAddObservationTool } from './deviceMemoryAddObservation'
import { deviceMemoryGetTool } from './deviceMemoryGet'
import { memoryAddTool } from './memoryAdd'
import { memoryChangeRowTool } from './memoryChangeRow'
import { memoryResetSectionTool } from './memoryResetSection'
import { memorySaveTool } from './memorySave'
import { roomMemoryAddObservationTool } from './roomMemoryAddObservation'
import { roomMemoryGetTool } from './roomMemoryGet'

/** The memory tools: the agent's, the console's and the room's memory (AI Mixing's memory-tools). */
export const memoryTools = [
  agentMemoryGetTool,
  agentMemoryAddObservationTool,
  deviceMemoryGetTool,
  deviceMemoryAddObservationTool,
  roomMemoryGetTool,
  roomMemoryAddObservationTool,
  memoryAddTool,
  memoryChangeRowTool,
  memorySaveTool,
  memoryResetSectionTool,
] as const
