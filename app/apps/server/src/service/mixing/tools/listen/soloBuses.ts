import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { readSoloBuses } from '../../mixAnalysis/listen/solo/readSoloBuses'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const soloBusesTool = defineTool({
  name: 'solo_buses',
  description:
    "The console's solo bus and how to listen through it: whether it reaches this computer and how (an X32 sends it by itself; an X Air needs its headphones output cabled into its inputs), what is soloed now and by whom, whether to ask the person first, PFL or AFL, which kinds of strips it can solo, and the mix buses someone named as solo or headphone buses. Changes nothing. Read it once before audio_listen {solo}.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  review: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return readSoloBuses()
  },
})
