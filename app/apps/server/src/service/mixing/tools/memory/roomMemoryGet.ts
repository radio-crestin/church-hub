import { z } from 'zod'

import { ROWS, roomIdField } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { readMemoryAs, roomMemorySource } from '../../memory'

export const roomMemoryGetTool = defineTool({
  name: 'room_memory_get',
  description: `Read the room's memory: a summary of the room (its size, shape, speakers, mic positions and measurements: room_get has the full detail) and the dated observations of past sessions (its sound, feedback frequencies found, what worked, what to avoid). Read it at the START of every session, together with agent_memory_get and device_memory_get. ${ROWS}`,
  input: z.object({ roomId: roomIdField }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ roomId }, caller) => {
    const source = roomMemorySource(roomId)
    return { roomId: source.target.key, ...readMemoryAs(caller, source) }
  },
})
