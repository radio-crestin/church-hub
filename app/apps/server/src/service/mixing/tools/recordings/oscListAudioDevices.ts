import { z } from 'zod'

import { listAudioDevices } from '../../audio/listAudioDevices'
import { currentSession } from '../../console/consoleConnection'
import { PRACTICE_AUDIO_DEVICE } from '../../listen/practiceAudioDevice'
import { defineTool } from '../../mcp/defineTool'

export const oscListAudioDevicesTool = defineTool({
  name: 'osc_list_audio_devices',
  description:
    'List the sound cards on this computer with their input and output channel counts, sample rates and buffer sizes. The console\'s USB interface is marked `mixer` (an X32 shows as "X-USB", an XR18 as "XR18"). Use a device\'s `id` to record from it or play through it; recording needs inputs > 0. `notes` flags limits, e.g. `wasapi-8-channels` (only USB 1-8 without ASIO). The `null` device is silence, for testing; while the practice mixer is connected its own card (`practice`, a band on 32 inputs) is listed too.',
  input: z.object({
    refresh: z
      .boolean()
      .optional()
      .describe('Read the devices again (after one was plugged in)'),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ refresh }) => {
    const devices = await listAudioDevices(refresh)
    const practice = currentSession()?.address.kind === 'practice'
    return { devices: practice ? [...devices, PRACTICE_AUDIO_DEVICE] : devices }
  },
})
