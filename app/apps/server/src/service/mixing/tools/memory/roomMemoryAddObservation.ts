import { z } from 'zod'

import {
  observationFields,
  ROOM_TOPICS,
  ROWS,
  roomIdField,
} from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { addObservationAs, roomMemorySource } from '../../memory'

export const roomMemoryAddObservationTool = defineTool({
  name: 'room_memory_add_observation',
  description: `Add a dated observation to the room's memory: what the next session in this room should know (a room mode or reflection heard, a feedback frequency and which mic and speaker caused it, how a singer or instrument sounds best, what worked, what to avoid, what the user said). Do it at the END of every session for each new finding; facts about the console itself go to device_memory_add_observation. ${ROWS}`,
  input: z.object({ roomId: roomIdField, ...observationFields(ROOM_TOPICS) }),
  permission: 'mixing.control',
  review: true,
  run: ({ roomId, ...observation }, caller) => {
    const source = roomMemorySource(roomId)
    return {
      roomId: source.target.key,
      ...addObservationAs(caller, source, observation),
    }
  },
})
