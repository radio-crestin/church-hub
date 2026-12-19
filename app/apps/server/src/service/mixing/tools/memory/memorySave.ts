import { z } from 'zod'

import { targetFields } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import {
  memorySourceOf,
  readMemory,
  requirePerson,
  saveMemoryAsUser,
} from '../../memory'

export const memorySaveTool = defineTool({
  name: 'memory_save',
  description:
    "For the app: a person saves a whole memory as markdown (the `content` the *_get tools return, edited). Summary sections whose text they changed stay as they wrote them (until memory_reset_section); rows they removed can't come back from agents; rows they changed count as theirs. Not for agents.",
  input: z.object({
    ...targetFields,
    content: z.string().describe('The whole memory as markdown'),
  }),
  permission: 'mixing.control',
  run: ({ scope, deviceId, roomId, content }, caller) => {
    requirePerson(caller, 'memory_save')
    const source = memorySourceOf(scope, { deviceId, roomId })
    saveMemoryAsUser(source, content)
    return readMemory(source)
  },
})
