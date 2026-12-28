import { z } from 'zod'

import { obsConnectionInfo } from './obsConnectionInfo'
import { broadcastOBSConnectionStatus } from '../../../../websocket'
import { getOBSConfig, updateOBSConfig } from '../../../livestream/obs/config'
import { connectObs } from '../../../livestream/obs/connectObs'
import type { ObsNeeds } from '../../../livestream/obs/this-computer/types'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { MixingConflictError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { readInventory } from '../../obs/inventory/readInventory'
import { obsRequester } from '../../obs/obsRequester'

/** What the person does, for the agent to tell them. */
const NEXT: Record<ObsNeeds, string> = {
  close_obs:
    'OBS is open on this computer with its connection off. Ask the person to close OBS, then call this again: Church Hub switches the connection on, and they open OBS once more. Nothing is typed in OBS.',
  open_obs:
    'OBS is closed, and its connection is set up. Ask the person to open OBS; Church Hub then connects by itself (obs_status shows it).',
  find_obs:
    'No OBS was ever opened on this computer. Ask the person to open OBS here once, or for the address of the computer it runs on (host, port, password).',
  wait: 'OBS is starting: call this again in a few seconds.',
}

export const obsConnectTool = defineTool({
  name: 'obs_connect',
  description:
    "Connect to OBS Studio through Church Hub's Livestream OBS connection (the one Settings › Livestream › OBS sets up; OBS 28+: Tools → WebSocket Server Settings, port 4455). " +
    "Without host, port or password it connects at the saved address, and an OBS on this computer needs nothing typed: its port and password are read from OBS's own settings, and its connection is switched on where it never was (the error then says what the person does). " +
    'With them, it saves them there first (the password is sealed, never shown or logged). ' +
    "Returns the connection, OBS's version, scenes, cameras, audio inputs and their current sync settings, and where each is used " +
    '(usedInScenes, hiddenInScenes, onProgram, global; mixerCandidate on the inputs that look like the mixer).',
  input: z.object({
    host: z
      .string()
      .min(1)
      .optional()
      .describe('Where OBS runs (default: the saved address)'),
    port: z
      .number()
      .int()
      .min(1)
      .max(65535)
      .optional()
      .describe('Its WebSocket port (default: the saved one, 4455)'),
    password: z
      .string()
      .optional()
      .describe('The WebSocket server password, when OBS asks for one'),
  }),
  permission: 'mixing.setup',
  run: async ({ host, port, password }, caller) => {
    if (host !== undefined || port !== undefined || password !== undefined) {
      requirePermission(
        caller,
        'settings.edit',
        "Changing Livestream's OBS settings",
      )
      await updateOBSConfig({
        ...(host !== undefined && { host }),
        ...(port !== undefined && { port }),
        ...(password !== undefined && { password }),
      })
    }
    let needs: ObsNeeds | null
    try {
      needs = await connectObs({
        maySetUp: caller.permissions.includes('settings.edit'),
      })
    } catch (error) {
      const config = await getOBSConfig()
      throw new MixingConflictError(
        `Could not connect to OBS at ${config.host}:${config.port}: ${error instanceof Error ? error.message : String(error)}. ` +
          'Check that OBS runs and its WebSocket server is on (Tools → WebSocket Server Settings), and the password.',
      )
    } finally {
      broadcastOBSConnectionStatus(obsConnection.getConnectionStatus())
    }
    if (needs) throw new MixingConflictError(NEXT[needs])
    const obs = obsRequester()
    const version = await obs.request<{
      obsVersion: string
      obsWebSocketVersion: string
    }>('GetVersion')
    return {
      connection: {
        ...(await obsConnectionInfo()),
        obsVersion: version.obsVersion,
        webSocketVersion: version.obsWebSocketVersion,
      },
      ...(await readInventory(obs)),
    }
  },
})
