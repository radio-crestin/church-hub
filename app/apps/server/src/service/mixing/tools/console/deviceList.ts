import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { describeVirtualDevice } from '../../mixers/virtual/device/describeVirtualDevice'
import { readVirtualDevice } from '../../mixers/virtual/device/readVirtualDevice'
import { listConsoles } from '../listConsoles'

export const deviceListTool = defineTool({
  name: 'device_list',
  description:
    'List the saved consoles (Settings › Mixing › Devices): each has an id, a name, its kind (x32, xair or practice), its address and its room. One is chosen at a time (`active`), and every console tool works on it; `status` is its connection. Tools that take a deviceId take one of these ids. `softwareMixer` is the broadcast mix once listed (device_add_software_mixer; id "virtual"): the console it reads from (`sourceDeviceId`), its room, and whether it follows the chosen console now; it is never written to that console.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => {
    const software = readVirtualDevice()
    return {
      ...listConsoles(),
      softwareMixer: software ? describeVirtualDevice(software) : null,
    }
  },
})
