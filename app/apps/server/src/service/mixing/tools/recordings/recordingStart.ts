import { z } from 'zod'

import { sourceArg } from './recordingArgs'
import { defineTool } from '../../mcp/defineTool'
import { startRecording } from '../../recordings/recorder/startRecording'
import { checkDeviceId } from '../console/checkDeviceId'
import { deviceIdArg } from '../console/schemas'

export const recordingStartTool = defineTool({
  name: 'recording_start',
  description:
    'Record every console input as its own track over the console\'s USB audio interface (X Air: USB 1-18; X32: the X-USB card, up to 32; WING: USB 1-48), straight to disk, for as long as needed. X Air: records what the USB sends carry now, each as its track: a send at a channel tap (IN, the usual one) records that channel; a send at AIN records the input socket, named after the channels that take that socket. Sends carrying a mix (Main L/R) are kept and not recorded, never re-routed. A channel no send carries can go on a free send as a suggestion. With routing "ask" (default) the changes the user decided before for this console are made and only new ones come back as status "needs_routing" with their ids, why, and a table per USB channel (now, after, track): show the table and ask the user; "apply" makes approve (default: the suggested ones) and remembers the choice; "keep" changes nothing. X32: "apply" puts each input on its own card channel; WING: each channel\'s input, both sides of a stereo one, on a USB send of its own, never one that carries a mix; "keep" records as it is. Every routing change goes through the change log and is put back when the recording stops. When the computer sees fewer USB channels than the console has (Windows without ASIO), what it can is recorded and "missing" says which inputs are not and why. Answers once audio comes in, with the free disk space.',
  input: z.object({
    deviceId: deviceIdArg,
    name: z
      .string()
      .optional()
      .describe('Name for the recording (default: the date and time)'),
    routing: z.enum(['ask', 'apply', 'keep']).default('ask'),
    audioDevice: z
      .string()
      .optional()
      .describe(
        "The computer's sound card to record from (osc_list_audio_devices id or name); the console's USB interface when omitted",
      ),
    channels: z
      .array(z.number().int().min(1))
      .optional()
      .describe(
        'Only these inputs (X Air 1-16, 17-18 the aux return; X32 1-32, by blocks of 8; WING: channels 1-40), on the first USB channels; needs routing "apply"',
      ),
    source: sourceArg,
    approve: z
      .array(z.string())
      .optional()
      .describe(
        'X Air, with routing "apply": the suggested changes to make (ids from needs_routing); the others are skipped',
      ),
    remember: z
      .boolean()
      .default(true)
      .describe(
        'X Air: keep this choice for the console, so the next recording does not ask',
      ),
    wait: z
      .boolean()
      .optional()
      .describe(
        "Kept for AI Mixing's callers: it always answers once audio comes in",
      ),
  }),
  permission: 'mixing.control',
  run: async ({ deviceId, wait: _, ...input }, caller) => {
    checkDeviceId(deviceId)
    const result = await startRecording(input, caller)
    if ('needsRouting' in result) {
      return {
        status: 'needs_routing',
        message:
          'Suggested changes to the USB routing, each a choice: show the user the table (what each USB channel carries now and after, and its track) and ask which to make, then call again with routing "apply" and approve (their ids), or "keep" to change nothing.',
        ...result.needsRouting,
      }
    }
    return {
      status: 'recording',
      ...(result.recording.missing && {
        missing: `Not recorded: ${result.recording.missing.labels}. ${result.recording.missing.why}`,
      }),
      ...(result.notes.length > 0 && { notes: result.notes }),
      recording: result.recording,
      disk: result.disk,
    }
  },
})
