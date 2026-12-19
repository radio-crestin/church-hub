import { z } from 'zod'

import { portArg } from './schemas'
import { updateSoftwareMixer } from './updateSoftwareMixer'
import { MixingInputError } from '../../console/mixingErrors'
import type { SavedConsole } from '../../consoles/types'
import { defineTool } from '../../mcp/defineTool'
import { VIRTUAL_MIXER_ID } from '../../mixers/types'
import type { VirtualDevice } from '../../mixers/virtual/device/types'
import { getRoom } from '../../rooms/getRoom'
import { soloLoopInput } from '../../soloLoop/parseSoloLoop'
import { updateConsole } from '../updateConsole'

export const deviceUpdateTool = defineTool({
  name: 'device_update',
  description:
    'Rename a saved console, change its address (a new IP, port or kind) or its room (`roomId`), or set its solo loop (`soloLoop`: the Phones out cabled back into one or two inputs, so `listen` hears what is soloed; null removes it). The chosen console moved to a new address connects there, now and at every start. Once a loop is set, writes that would feed the phones back round (a loop channel on the main or a send, its input re-patched, the USB send carrying it moved) are refused unless confirmed. deviceId "virtual" is the broadcast mix (device_add_software_mixer): rename it, set the console it reads from (`sourceDeviceId`) or a room of its own (`roomId`; null: its console\'s).',
  input: z.object({
    deviceId: z
      .string()
      .describe('The console to change (device_list), or "virtual"'),
    name: z.string().optional(),
    deviceType: z.enum(['x32', 'xair']).optional(),
    ip: z.string().optional().describe('Its new IP address'),
    port: portArg,
    roomId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "The room it mixes in (room_list); null: a console's first room, the broadcast mix's console's room",
      ),
    sourceDeviceId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        'The broadcast mix only: the saved console it reads from; null: whichever console is chosen',
      ),
    soloLoop: soloLoopInput.nullable().optional(),
  }),
  permission: 'mixing.setup',
  run: async ({
    deviceId,
    name,
    deviceType,
    ip,
    port,
    roomId,
    sourceDeviceId,
    soloLoop,
  }): Promise<SavedConsole | VirtualDevice> => {
    if (deviceId === VIRTUAL_MIXER_ID) {
      const given = { deviceType, ip, port, soloLoop }
      return updateSoftwareMixer({
        name,
        sourceDeviceId,
        roomId,
        consoleOnly: Object.entries(given)
          .filter(([, value]) => value !== undefined)
          .map(([key]) => key),
      })
    }
    if (sourceDeviceId !== undefined) {
      throw new MixingInputError(
        'sourceDeviceId is the broadcast mix\'s (deviceId "virtual"): a console reads from no other',
      )
    }
    if (roomId) getRoom(roomId)
    return updateConsole(deviceId, {
      ...(name !== undefined && { name }),
      ...(deviceType !== undefined && { kind: deviceType }),
      ...(ip !== undefined && { host: ip }),
      ...(port !== undefined && { port }),
      ...(roomId !== undefined && { roomId: roomId ?? undefined }),
      ...(soloLoop !== undefined && { soloLoop }),
    })
  },
})
