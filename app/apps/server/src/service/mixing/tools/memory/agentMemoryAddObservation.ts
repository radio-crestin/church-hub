import { z } from 'zod'

import { AGENT_TOPICS, observationFields, ROWS } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { addObservationAs, agentMemorySource } from '../../memory'

export const agentMemoryAddObservationTool = defineTool({
  name: 'agent_memory_add_observation',
  description: `Add a row to the agent memory when someone states a preference, a habit or a rule that holds everywhere ("I like vocals dry", "never touch the drummer's monitor mix without asking"). Console facts go to device memory, room facts to room memory. ${ROWS}`,
  input: z.object(observationFields(AGENT_TOPICS)),
  permission: 'mixing.control',
  review: true,
  run: (observation, caller) =>
    addObservationAs(caller, agentMemorySource(), observation),
})
