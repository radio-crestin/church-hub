import { z } from 'zod'

import { audioArg, camerasArg, sceneArg } from './obsArgs'
import { defineTool } from '../../mcp/defineTool'
import { startSyncTest } from '../../obs/run/startSyncTest'
import { summarizeRun } from '../../obs/run/summarizeRun'

export const obsSyncStartTool = defineTool({
  name: 'obs_sync_start',
  description:
    'Start a camera sync test. OBS gets a test scene with the cameras side by side on program (and only the mixer audio unmuted); ' +
    "it then waits for a flash screen: give the user the flash page's link to open on a phone (page.network), or have them press " +
    '"Flash on this screen" in Settings › Livestream › Cameras. They hold the screen where every camera sees it, next to a mic that feeds the stream, and tap Start: ' +
    "OBS records while it flashes and beeps 8 times, then OBS is put back as it was and each camera's delay is measured. Follow it with " +
    'obs_sync_status (waitSeconds). Refuses while OBS streams, unless allowWhileStreaming (viewers would see the test). Without cameras it measures those ' +
    'visible in the scene given, else in some scene (leftOutCameras says which were left out and why); without audioInput, the mixer input the stream uses, ' +
    'and it refuses with every candidate when that is unclear.',
  input: z.object({
    cameras: camerasArg,
    scene: sceneArg,
    audioInput: audioArg,
    micDistanceM: z
      .number()
      .min(0)
      .max(30)
      .optional()
      .describe(
        "How far the flash screen's speaker is from the mic that hears it, in metres (sound takes 2.9 ms per metre); default 0",
      ),
    allowWhileStreaming: z.boolean().optional(),
  }),
  permission: 'mixing.control',
  run: async (input) => {
    const run = await startSyncTest(input)
    return {
      ...summarizeRun(run, true),
      next:
        'Send the user the flash page link (a phone on the same network: page.network), or have them press "Flash on this screen" in Settings › Livestream › Cameras. ' +
        'Then call obs_sync_status with waitSeconds: 60.' +
        (run.leftOutCameras
          ? ' Tell the user which cameras were left out (leftOutCameras) and why.'
          : ''),
    }
  },
})
