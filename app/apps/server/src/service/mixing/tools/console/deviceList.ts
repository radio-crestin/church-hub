import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { describeVirtualDevice } from '../../mixers/virtual/device/describeVirtualDevice'
import { readVirtualMixers } from '../../mixers/virtual/store/readVirtualMixers'
import { listConsoles } from '../listConsoles'

export const deviceListTool = defineTool({
  name: 'device_list',
  description:
    'List the saved consoles (Settings › Mixing › Devices): each has an id, a name, its kind (x32, xair or practice), its address and its room. One is chosen at a time (`active`), and every console tool works on it; `status` is its connection. Tools that take a deviceId take one of these ids. `softwareMixers` are the virtual mixers, made on this computer (one is there from the start, id "virtual"; mixer_create makes others): the console their USB inputs come from (`sourceDeviceId`; null: whichever is chosen), their room, and whether they follow the chosen console now; they never write to a console.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: () => ({
    ...listConsoles(),
    softwareMixers: readVirtualMixers().mixers.map(describeVirtualDevice),
  }),
})
