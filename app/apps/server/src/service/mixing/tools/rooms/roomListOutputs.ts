import { z } from 'zod'

import {
  currentSession,
  getMixingStatus,
} from '../../console/consoleConnection'
import { mixerFamily } from '../../family/mixerFamily'
import { defineTool } from '../../mcp/defineTool'
import { liveOutputs } from '../../rooms/outputs/liveOutputs'
import { outputCatalogue } from '../../rooms/outputs/outputCatalogue'
import { requireRoom } from '../../rooms/requireRoom'
import { roomIdInput } from '../../rooms/schemas'
import { sharedOutput } from '../../rooms/sharedOutput'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'
import { getActiveConsole } from '../getActiveConsole'

export const roomListOutputsTool = defineTool({
  name: 'room_list_outputs',
  description:
    "The outputs a speaker can be driven from, to fill room_set_speaker's output: the mixes whose EQ and level tune it (X Air: Main L/R, Bus 1-6; X32: Main L/R/C, Bus 1-16, Matrix 1-6; WING: Main L/R, Bus 1-16, Matrix 1-8) and the physical sockets (X Air: main and aux outs; X32: local XLR out 1-16, aux out 1-6, P16 1-16; WING: local out 1-8, aux out 1-8) with what feeds each, e.g. \"Out 9 ← Bus 3 'Monitor L'\". With the console connected its routing and bus names are read live (live: true); without one it lists the default catalogue of mixerType, else of the saved console's kind, else an X32's (live: false). Propose an output per speaker from it and ask the user to confirm; store the option's ref (it holds both the mix and the socket). Also lists the room's speakers that share one mix (measured and tuned together).",
  input: z.object({
    deviceId: deviceIdArg,
    mixerType: z
      .enum(['x32', 'xair', 'wing'])
      .optional()
      .describe(
        'Without a connected console: list the default catalogue of this kind',
      ),
    model: z
      .enum(['XR18', 'XR16', 'XR12'])
      .optional()
      .describe(
        'X Air model (6, 4 or 2 aux outs); default the connected one, else XR18',
      ),
    roomId: roomIdInput,
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ deviceId, mixerType, model, roomId }) => {
    checkDeviceId(deviceId)
    const session =
      deviceId !== undefined || !mixerType ? currentSession() : null
    const saved = getActiveConsole().console
    const outputs = session
      ? await liveOutputs(
          mixerFamily(session.address.kind),
          model ?? getMixingStatus().console?.model,
          saved?.id,
        )
      : outputCatalogue(
          mixerType ?? (saved ? mixerFamily(saved.kind) : 'x32'),
          model,
        )
    const room = requireRoom(roomId)
    const sharedOutputs = room.speakers.flatMap((speaker) => {
      const note = sharedOutput(room, speaker.id)
      return note ? [{ speakerId: speaker.id, note }] : []
    })
    return { live: session !== null, outputs, sharedOutputs }
  },
})
