import { z } from 'zod'

import { recordSourceArg } from './schemas'
import { MixingInputError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { writerOf } from '../../mcp/writerOf'
import { PLAYBACK_OWNER } from '../../recordings/playback/playbackOwner'
import { applyMultitrackRouting } from '../../routing/applyMultitrackRouting'
import { applyRoutingWithRestore } from '../../routing/applyRoutingWithRestore'
import { compactList } from '../../routing/compactList'
import { getUsbRouting } from '../../routing/getUsbRouting'
import { planPlaybackRouting } from '../../routing/planPlaybackRouting'
import { requireRoutingSetup } from '../../routing/requireRoutingSetup'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const usbRoutingSetTool = defineTool({
  name: 'usb_routing_set',
  description:
    'Change the USB routing. "multitrack": X Air: the recording\'s suggested and approved changes (a missing channel on a free send at tap IN; sends carrying a mix such as Main L/R are never touched); X32 and the practice mixer: each input on its own card channel; WING: each channel\'s input on a USB send of its own (never one that carries a mix). It stays set (undo it from the change log). ' +
    '"playback": switch the given channels to their USB returns (X32: whole blocks of 8; a WING: USB N on channel N), saving what they were first: put it back with usb_routing_restore. ' +
    "Show the user what will change (dryRun) and ask before changing it. Needs mixing.setup (routing is the console's setup), except for a dryRun.",
  input: z.object({
    deviceId: deviceIdArg,
    preset: z.enum(['multitrack', 'playback']),
    channels: z
      .array(z.number().int().min(1))
      .optional()
      .describe(
        'For "playback": the channels to play from USB (X Air 17-18: the aux return)',
      ),
    source: recordSourceArg,
    dryRun: z
      .boolean()
      .default(false)
      .describe('Say what would change, change nothing'),
  }),
  permission: 'mixing.control',
  run: async ({ deviceId, preset, channels, source, dryRun }, caller) => {
    checkDeviceId(deviceId)
    if (preset === 'multitrack') {
      if (dryRun) {
        return {
          dryRun,
          changes: (await getUsbRouting(source)).multitrackChanges,
        }
      }
      const writer = writerOf(caller, 'Multitrack USB routing')
      return { changed: await applyMultitrackRouting(writer, source) }
    }
    if (!channels?.length) {
      throw new MixingInputError('Give the channels to switch to USB')
    }
    const plan = await planPlaybackRouting(channels)
    if (dryRun) return { dryRun, ...plan }
    requireRoutingSetup(
      plan.changes.map((c) => c.address),
      caller.permissions,
    )
    const label = `Channels ${compactList(channels)} on USB`
    const { applied } = await applyRoutingWithRestore({
      label,
      owner: PLAYBACK_OWNER,
      changes: plan.changes,
      writer: writerOf(caller, label),
    })
    return { ...plan, applied, restoreWith: 'usb_routing_restore' }
  },
})
