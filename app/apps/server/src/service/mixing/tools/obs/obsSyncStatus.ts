import { z } from 'zod'

import { canControl } from './canControl'
import { defineTool } from '../../mcp/defineTool'
import { summarizeRun } from '../../obs/run/summarizeRun'
import { syncTestStatus } from '../../obs/run/syncTestStatus'

export const obsSyncStatusTool = defineTool({
  name: 'obs_sync_status',
  description:
    "The current or last camera sync test: waiting for the flash screen, recording, analysing, measured (each camera's delay: picture after sound, " +
    "pairs found, jitter, confidence, and the plan: the mixer audio's new sync offset and each camera's Render Delay, before → after), or failed and why. " +
    'leftOutCameras lists the cameras the default set left out and why. waitSeconds waits for a running test to finish.',
  input: z.object({
    waitSeconds: z.number().min(0).max(120).default(0),
  }),
  permission: 'mixing.view',
  readOnly: true,
  run: async ({ waitSeconds }, caller) =>
    summarizeRun(await syncTestStatus(waitSeconds), canControl(caller)),
})
