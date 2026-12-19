import { z } from 'zod'

import { sendConsoleStates } from '../../broadcast/follow/consoleFollow'
import { mixingLogger } from '../../logger'
import { defineTool } from '../../mcp/defineTool'
import { describeVirtualDevice } from '../../mixers/virtual/device/describeVirtualDevice'
import { upsertVirtualDevice } from '../../mixers/virtual/device/upsertVirtualDevice'
import { getActiveConsole } from '../getActiveConsole'

export const deviceAddSoftwareMixerTool = defineTool({
  name: 'device_add_software_mixer',
  description:
    'Put the broadcast (livestream) mix in the device list as a mixer of its own (device_list `softwareMixer`, id "virtual"): Church Hub\'s virtual mixer, made on this computer from a console\'s USB channels. It reads from a saved console (`sourceDeviceId`), follows that console\'s mutes while it is the chosen one, and shares its room (or has a room of its own, `roomId`); it gets device memory of its own (device_memory_get deviceId "virtual"). It never writes to that console. There is one per computer: when it is listed already, this links it to the console given and returns it. Mixer tools reach it with mixer "virtual"; its inserts and profiles are the broadcast_* tools. (The practice mixer is device_add with deviceType "practice".)',
  input: z.object({
    sourceDeviceId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        'The saved console it reads from (device_list); default: the chosen console; null: whichever console is chosen',
      ),
    name: z.string().optional().describe('Defaults to "Broadcast mix"'),
    roomId: z
      .string()
      .min(1)
      .nullable()
      .optional()
      .describe(
        "A room of its own (room_list); null or omitted: its console's room",
      ),
  }),
  permission: 'mixing.setup',
  run: async ({ sourceDeviceId, name, roomId }) => {
    const source =
      sourceDeviceId === undefined
        ? (getActiveConsole().console?.id ?? null)
        : sourceDeviceId
    const saved = upsertVirtualDevice({
      sourceConsoleId: source,
      ...(name !== undefined && { name }),
      ...(roomId !== undefined && { roomId }),
    })
    await sendConsoleStates({ force: false }).catch((error) =>
      mixingLogger.warn('The broadcast mix missed its new console', {
        error: String(error),
      }),
    )
    return describeVirtualDevice(saved)
  },
})
