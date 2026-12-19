import { z } from 'zod'

import { targetFields } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { addObservationAs, memorySourceOf, readMemory } from '../../memory'

export const memoryAddTool = defineTool({
  name: 'memory_add',
  description:
    'For the app: add a row to a memory, written by whoever calls (a person in the app, or an agent by its name). Returns the row and the memory as it is now.',
  input: z.object({
    ...targetFields,
    text: z.string().min(1).describe("The row's text"),
    topic: z.string().min(1).describe('One word to grep by'),
  }),
  permission: 'mixing.control',
  run: ({ scope, deviceId, roomId, text, topic }, caller) => {
    const source = memorySourceOf(scope, { deviceId, roomId })
    return {
      ...addObservationAs(caller, source, { text, topic }),
      ...readMemory(source),
    }
  },
})
