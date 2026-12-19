import { z } from 'zod'

import { sendConsoleStates } from '../../broadcast/follow/consoleFollow'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import { deleteVirtualDevice } from '../../mixers/virtual/device/deleteVirtualDevice'
import { readVirtualDevice } from '../../mixers/virtual/device/readVirtualDevice'
import { removeConsole } from '../removeConsole'

export const deviceRemoveTool = defineTool({
  name: 'device_remove',
  description:
    'Remove a saved console (device_list). The chosen console is disconnected first. "virtual" takes the broadcast mix off the list: it follows whichever console is chosen again, in its room (its memory is kept).',
  input: z.object({
    deviceId: z
      .string()
      .describe('The console to remove (device_list), or "virtual"'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId }) => {
    if (deviceId === VIRTUAL_MIXER_ID) {
      if (!readVirtualDevice()) {
        throw new MixingInputError(
          'The broadcast mix is not in the device list',
        )
      }
      deleteVirtualDevice()
      await sendConsoleStates({ force: false })
      return { removed: deviceId }
    }
    await removeConsole(deviceId)
    return { removed: deviceId }
  },
})
