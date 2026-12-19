import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { getLevels } from '../getLevels'

export const oscGetLevelsTool = defineTool({
  name: 'osc_get_levels',
  description:
    'The level now per strip in dBFS, e.g. {"ch/01": -18.2, "main/st": -12} (a stereo strip\'s louder side), plus each strip\'s gate and compressor gain reduction. The compact form of osc_get_meters.',
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.view',
  readOnly: true,
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return getLevels()
  },
})
