import { z } from 'zod'

import { checkDeviceId } from './checkDeviceId'
import { deviceIdArg } from './schemas'
import { defineTool } from '../../mcp/defineTool'
import { disconnectMixer } from '../disconnectMixer'

export const oscDisconnectDeviceTool = defineTool({
  name: 'osc_disconnect_device',
  description:
    "Disconnect the console. It stays saved, and isn't connected at start until it is chosen again (osc_connect_device). Disconnecting resumes every parameter the operator held.",
  input: z.object({ deviceId: deviceIdArg }),
  permission: 'mixing.setup',
  run: ({ deviceId }) => {
    checkDeviceId(deviceId)
    return disconnectMixer()
  },
})
