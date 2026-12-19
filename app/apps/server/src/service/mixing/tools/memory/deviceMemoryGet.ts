import { z } from 'zod'

import { deviceIdField, ROWS } from './memoryInputs'
import { defineTool } from '../../mcp/defineTool'
import { deviceMemorySource, readMemoryAs } from '../../memory'

export const deviceMemoryGetTool = defineTool({
  name: 'device_memory_get',
  description: `Read the console's memory (one per saved console): its model, firmware and address, its layout (channel, bus, DCA and FX names while it is connected), and the dated observations of past sessions (quirks, noisy channels or preamps, FX slots in use, what works and what to avoid). Read it at the START of every session, before changing the console, together with agent_memory_get and room_memory_get. ${ROWS}`,
  input: z.object({ deviceId: deviceIdField }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }, caller) => {
    const source = deviceMemorySource(deviceId)
    return { deviceId: source.target.key, ...readMemoryAs(caller, source) }
  },
})
