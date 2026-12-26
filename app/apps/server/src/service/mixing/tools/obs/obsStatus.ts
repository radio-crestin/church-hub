import { z } from 'zod'

import { canControl } from './canControl'
import { obsConnectionInfo } from './obsConnectionInfo'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { defineTool } from '../../mcp/defineTool'
import { soundSync } from '../../obs/hold/soundSync'
import { readInventory } from '../../obs/inventory/readInventory'
import { obsRequester } from '../../obs/obsRequester'
import { listSyncProfiles } from '../../obs/profiles/listSyncProfiles'
import { summarizeRun } from '../../obs/run/summarizeRun'
import { syncState } from '../../obs/run/syncState'

export const obsStatusTool = defineTool({
  name: 'obs_status',
  description:
    "OBS now, through Church Hub's Livestream OBS connection: the connection, scenes, cameras (with their Render Delay; maybeOverlay on NDI and network feeds), " +
    'audio inputs (with their sync offset; looksLikeMixer, and mixerCandidate: default, ask or unused), where each input is used ' +
    '(usedInScenes: visible there; hiddenInScenes; onProgram; global audio), warnings (the mixer carried twice), soundSync (whether the mixer sound OBS plays is lined up with the cameras, and why it must be measured again), whether it streams or records, ' +
    'the last sync test, the last sync change (lastApplied, which obs_sync_undo puts back) and the saved sync profiles.',
  input: z.object({}),
  permission: 'mixing.view',
  readOnly: true,
  run: async (_input, caller) => {
    const { run, applied } = syncState()
    const shared = {
      lastTest: summarizeRun(run, canControl(caller)),
      lastApplied: applied,
      profiles: listSyncProfiles(),
    }
    if (!obsConnection.isConnected()) {
      return {
        connection: await obsConnectionInfo(),
        error:
          'OBS is not connected: connect it in Settings › Livestream › OBS (or obs_connect).',
        ...shared,
      }
    }
    const obs = obsRequester()
    const inventory = await readInventory(obs)
    return {
      connection: await obsConnectionInfo(),
      ...inventory,
      soundSync: await soundSync(obs, inventory),
      ...shared,
    }
  },
})
