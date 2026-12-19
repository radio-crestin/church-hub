import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getMeters, METER_CATEGORIES } from '../getMeters'

export const oscGetMetersTool = defineTool({
  name: 'osc_get_meters',
  description:
    "The console's meters now, by bank, in dBFS: inputs (before the fader), gate and compressor gain reduction, buses, matrices and the main (after the fader). Each reading is flagged `hot` above -6 dBFS and `clip` at full scale. The console streams them for a few seconds after a read, so the first read may wait a moment; `ageMs` says how fresh they are.",
  input: z.object({
    deviceId: deviceIdArg,
    category: z
      .enum(METER_CATEGORIES)
      .default('all')
      .describe(
        'Only one kind: input, gate, compressor, bus, main, main_out (X Air), matrix',
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, category }) => {
    checkDeviceId(deviceId)
    return getMeters(category)
  },
})
