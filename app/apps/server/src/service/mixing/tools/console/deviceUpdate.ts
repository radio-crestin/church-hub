import { z } from 'zod'

import { portArg } from './schemas'
import { MixingInputError } from '../../console/mixingErrors'
import type { SavedConsole } from '../../consoles/types'
import { defineTool } from '../../mcp/defineTool'
import { trackConsoles } from '../../mixers/changes/trackConsoles'
import type { VirtualDevice } from '../../mixers/virtual/device/types'
import { isVirtualMixer } from '../../mixers/virtual/isVirtualMixer'
import { updateVirtualMixer } from '../../mixers/virtual/updateVirtualMixer'
import { getRoom } from '../../rooms/getRoom'
import { soloLoopInput } from '../../soloLoop/parseSoloLoop'
import { mixerWriter } from '../mixers/mixerWriter'
import { updateConsole } from '../updateConsole'

export const deviceUpdateTool = defineTool({
  name: 'device_update',
  description:
    "Rename a saved console, change its address (a new IP, port or kind) or its room (`roomId`), or set its solo loop (`soloLoop`: the Phones out cabled back into one or two inputs, so `listen` hears what is soloed; null removes it). The chosen console moved to a new address connects there, now and at every start. Once a loop is set, writes that would feed the phones back round (a loop channel on the main or a send, its input re-patched, the USB send carrying it moved) are refused unless confirmed. A virtual mixer (its id from device_list): rename it, set the console its USB inputs come from (`sourceDeviceId`) or a room of its own (`roomId`; null: its console's). Each change is logged in Changes, to undo.",
  input: z.object({
    deviceId: z
      .string()
      .describe('The console or virtual mixer to change (device_list)'),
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
        "The room it mixes in (room_list); null: a console's first room, a virtual mixer's console's room",
      ),
    sourceDeviceId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        'A virtual mixer only: the saved console its USB inputs come from; null: whichever console is chosen',
      ),
    soloLoop: soloLoopInput.nullable().optional(),
  }),
  permission: 'mixing.setup',
  run: async (
    { deviceId, name, deviceType, ip, port, roomId, sourceDeviceId, soloLoop },
    caller,
  ): Promise<SavedConsole | VirtualDevice> => {
    const writer = mixerWriter(caller)
    if (isVirtualMixer(deviceId)) {
      const given = Object.entries({ deviceType, ip, port, soloLoop })
        .filter(([, value]) => value !== undefined)
        .map(([key]) => key)
      if (given.length > 0) {
        throw new MixingInputError(
          `A virtual mixer has no ${given.join(', ')}: those are a console's`,
        )
      }
      return updateVirtualMixer(
        deviceId,
        { name, sourceConsoleId: sourceDeviceId, roomId },
        writer,
      )
    }
    if (sourceDeviceId !== undefined) {
      throw new MixingInputError(
        "sourceDeviceId is a virtual mixer's: a console reads from no other",
      )
    }
    if (roomId) getRoom(roomId)
    return trackConsoles(writer, () =>
      updateConsole(deviceId, {
        ...(name !== undefined && { name }),
        ...(deviceType !== undefined && { kind: deviceType }),
        ...(ip !== undefined && { host: ip }),
        ...(port !== undefined && { port }),
        ...(roomId !== undefined && { roomId: roomId ?? undefined }),
        ...(soloLoop !== undefined && { soloLoop }),
      }),
    )
  },
})
