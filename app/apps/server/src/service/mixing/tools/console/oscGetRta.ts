import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getRta } from '../getRta'

export const oscGetRtaTool = defineTool({
  name: 'osc_get_rta',
  description:
    "The console's real-time analyser now: dB per band, 20 Hz to 18.7 kHz on a log scale, with each band's frequency, of whatever the analyser measures. The console streams it for a few seconds after a read. `available` false: this console sends no analyser over OSC.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return getRta()
  },
})
