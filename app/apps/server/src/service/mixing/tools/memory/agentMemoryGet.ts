import { z } from 'zod'

import { ROWS } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { agentMemorySource, readMemoryAs } from '../../memory'

export const agentMemoryGetTool = defineTool({
  name: 'agent_memory_get',
  description: `Read the agent memory (one for this church, across every console and room): how they like to mix, their preferences, habits and rules. Read it FIRST at the start of every session, then device_memory_get and room_memory_get, and follow it. \`content\` is the memory as markdown; \`rows\` are its rows with their ids. ${ROWS}`,
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: (_input, caller) => readMemoryAs(caller, agentMemorySource()),
})
