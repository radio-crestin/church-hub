import { z } from 'zod'

import { defineTool } from '../../mcp/defineTool'
import { trackConsoles } from '../../mixers/changes/trackConsoles'
import { isVirtualMixer } from '../../mixers/virtual/isVirtualMixer'
import { removeVirtualMixer } from '../../mixers/virtual/removeVirtualMixer'
import { mixerWriter } from '../mixers/mixerWriter'
import { removeConsole } from '../removeConsole'

export const deviceRemoveTool = defineTool({
  name: 'device_remove',
  description:
    'Remove a saved console or a virtual mixer (device_list). The chosen console is disconnected first; a virtual mixer that plays is switched off first (on air, only a person does that), and goes with its channels and configurations. Remove one only when the user asked for it. Logged in Changes: its undo brings it back whole, under the same id.',
  input: z.object({
    deviceId: z.string().describe('The mixer to remove (device_list)'),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId }, caller) => {
    const writer = mixerWriter(caller)
    if (isVirtualMixer(deviceId)) {
      const { groupId } = await removeVirtualMixer(deviceId, writer)
      return { removed: deviceId, groupId }
    }
    await trackConsoles(writer, () => removeConsole(deviceId))
    return { removed: deviceId }
  },
})
