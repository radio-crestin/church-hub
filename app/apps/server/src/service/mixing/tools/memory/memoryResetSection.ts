import { z } from 'zod'

import { targetFields } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import {
  memorySourceOf,
  readMemory,
  requirePerson,
  resetMemorySection,
} from '../../memory'

export const memoryResetSectionTool = defineTool({
  name: 'memory_reset_section',
  description:
    'For the app: put a summary section a person edited ("The mixer", "Layout", "The room") back to the data it is generated from; their notes under it stay. Not for agents.',
  input: z.object({
    ...targetFields,
    heading: z
      .string()
      .min(1)
      .describe('The section\'s heading, without "## "'),
  }),
  permission: 'mixing.control',
  run: ({ scope, deviceId, roomId, heading }, caller) => {
    requirePerson(caller, 'memory_reset_section')
    const source = memorySourceOf(scope, { deviceId, roomId })
    resetMemorySection(source, heading)
    return readMemory(source)
  },
})
