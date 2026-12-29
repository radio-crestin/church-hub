import { z } from 'zod'

import { listAudioDevices } from '../../audio/listAudioDevices'
import { MixingInputError } from '../../console/mixingErrors'
import { PRACTICE_AUDIO_DEVICE } from '../../listen/practiceAudioDevice'
import { defineTool } from '../../mcp/defineTool'
import { emitMixingEvent } from '../../mixingEvents'
import { upsertConsoleAudioDevice } from '../../recordings/consoleAudioDevices'
import { currentConsole } from '../../recordings/currentConsole'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const oscSetAudioDeviceTool = defineTool({
  name: 'osc_set_audio_device',
  description:
    'Choose the sound card the connected console records from and plays through (osc_list_audio_devices: its id or name, e.g. "X-USB" for an X32, "XR18", "WING"), remembered for this console. recording_start, playback_start and osc_start_recording use it. channels limits how many inputs a recording takes (default: all the card has); sampleRate is the card\'s own rate when left out.',
  input: z.object({
    deviceId: deviceIdArg,
    audioDevice: z
      .string()
      .describe('The sound card, by id or name (osc_list_audio_devices)'),
    channels: z.number().int().min(1).max(48).optional(),
    sampleRate: z.number().int().min(8000).max(384000).optional(),
  }),
  permission: 'mixing.setup',
  run: async ({ deviceId, audioDevice, channels, sampleRate }) => {
    checkDeviceId(deviceId)
    const { key } = currentConsole()
    const devices = [...(await listAudioDevices()), PRACTICE_AUDIO_DEVICE]
    const device = devices.find(
      (d) => d.id === audioDevice || d.name === audioDevice,
    )
    if (!device) {
      throw new MixingInputError(
        `No sound card "${audioDevice}" on this computer. See osc_list_audio_devices.`,
      )
    }
    if (
      sampleRate &&
      device.sampleRates.length &&
      !device.sampleRates.includes(sampleRate)
    ) {
      throw new MixingInputError(
        `"${device.name}" runs at ${device.sampleRates.join(', ')} Hz, not ${sampleRate}.`,
      )
    }
    upsertConsoleAudioDevice(key, {
      id: device.id,
      name: device.name,
      ...(channels && { channels: Math.min(channels, device.inputs) }),
      ...(sampleRate && { sampleRate }),
    })
    emitMixingEvent({ type: 'recordings' })
    return {
      status: 'configured',
      audioDevice: {
        id: device.id,
        name: device.name,
        inputs: device.inputs,
        outputs: device.outputs,
      },
      channels: Math.min(channels ?? device.inputs, device.inputs),
      sampleRate: sampleRate ?? device.defaultSampleRate,
    }
  },
})
