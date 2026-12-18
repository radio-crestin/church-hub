import { z } from 'zod'

import { obsConnectionInfo } from './obsConnectionInfo'
import { broadcastOBSConnectionStatus } from '../../../../websocket'
import { getOBSConfig, updateOBSConfig } from '../../../livestream/obs/config'
import { obsConnection } from '../../../livestream/obs/websocket-client'
import { MixingConflictError } from '../../console/mixingErrors'
import { defineTool } from '../../mcp/defineTool'
import { requirePermission } from '../../mcp/requirePermission'
import { readInventory } from '../../obs/inventory/readInventory'
import { obsRequester } from '../../obs/obsRequester'

export const obsConnectTool = defineTool({
  name: 'obs_connect',
  description:
    "Connect to OBS Studio through Church Hub's Livestream OBS connection (the one Settings › Livestream › OBS sets up; OBS 28+: Tools → WebSocket Server Settings, port 4455). " +
    'Without host, port or password it connects with the saved settings; with them, it saves them there first (the password is sealed, never shown or logged). ' +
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
    const config = await getOBSConfig()
    obsConnection.enableAutoReconnect(true)
    try {
      await obsConnection.connect(config.host, config.port, config.password)
    } catch (error) {
      throw new MixingConflictError(
        `Could not connect to OBS at ${config.host}:${config.port}: ${error instanceof Error ? error.message : String(error)}. ` +
          'Check that OBS runs and its WebSocket server is on (Tools → WebSocket Server Settings), and the password.',
      )
    } finally {
      broadcastOBSConnectionStatus(obsConnection.getConnectionStatus())
    }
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
