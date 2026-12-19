import { z } from 'zod'

import {
  DEVICE_TOPICS,
  deviceIdField,
  observationFields,
  ROWS,
} from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { addObservationAs, deviceMemorySource } from '../../memory'

export const deviceMemoryAddObservationTool = defineTool({
  name: 'device_memory_add_observation',
  description: `Add a dated observation to the console's memory: something about THIS unit the next session should know (a quirk of its firmware, a broken or noisy channel or preamp, which FX slot does what, the USB/card setup, what worked, what to avoid, a notable change to its usual layout). Do it at the END of every session for each new finding; the room's sound, speakers, mics and band go to room_memory_add_observation instead. ${ROWS}`,
  input: z.object({
    deviceId: deviceIdField,
    ...observationFields(DEVICE_TOPICS),
  }),
  permission: 'mixing.control',
  review: true,
  run: ({ deviceId, ...observation }, caller) => {
    const source = deviceMemorySource(deviceId)
    return {
      deviceId: source.target.key,
      ...addObservationAs(caller, source, observation),
    }
  },
})
