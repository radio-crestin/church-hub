import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getMeters, METER_CATEGORIES } from '../getMeters'

export const oscGetMetersTool = defineTool({
  name: 'osc_get_meters',
  description:
    "The console's meters now, by bank, in dBFS: inputs (before the fader), gate and compressor gain reduction, buses, matrices and the main (after the fader); on an X Air also its other banks, as Mixer › More › All meters shows them: the input sockets and USB returns, the effects in and out, the outputs (aux, main, Ultranet, USB sends, phones), the automixer's gains and the DCAs. Each reading is flagged `hot` above -6 dBFS and `clip` at full scale. The console streams them for a few seconds after a read, so the first read may wait a moment; `ageMs` says how fresh they are.",
  input: z.object({
    deviceId: deviceIdArg,
    category: z
      .enum(METER_CATEGORIES)
      .default('all')
      .describe(
        "Only one kind: input, gate, compressor, bus, main, main_out (X Air), matrix; `all` is every strip's. An X Air's other banks: `console` (all of them), console_in (sockets and USB returns), console_fx (effects in/out), console_out (outputs), console_automix (automix gains, a reduction), console_dca",
      ),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId, category }) => {
    checkDeviceId(deviceId)
    return getMeters(category)
  },
})
