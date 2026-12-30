import {
  connectAtStartFromNowOn,
  getOBSConfig,
  updateOBSConfig,
} from './config'
import { isObsRunning } from './this-computer/isObsRunning'
import { obsServerFile } from './this-computer/obsServerFile'
import { readObsServer } from './this-computer/readObsServer'
import { switchOnObsServer } from './this-computer/switchOnObsServer'
import type { ObsNeeds } from './this-computer/types'
import { obsConnection } from './websocket-client'
import { isLoopbackHostname } from '../../../middleware/origins/isLoopbackHostname'
import type { OBSConfig } from '../types'

/** Nothing answers there: OBS is closed, closing or still starting, or its WebSocket server is off. */
const isRefused = (error: unknown) =>
  /Failed to connect|Connection ended/.test(String(error))

async function connectTo({ host, port, password }: OBSConfig) {
  await obsConnection.connect(host, port, password)
  // An attempt of its own may be on its way: that one tells.
  return obsConnection.isConnected() ? null : 'wait'
}

/**
 * This computer's OBS, which the saved port and password didn't reach: Church Hub reads both from OBS's own settings,
 * and switches its WebSocket server on where it never was, which OBS must be closed for.
 */
async function connectHere(
  config: OBSConfig,
  failure: unknown,
): Promise<ObsNeeds | null> {
  const file = obsServerFile()
  if (!file) {
    if (isRefused(failure)) return 'find_obs'
    throw failure
  }
  let server = readObsServer(file)
  if (!server.enabled) {
    if (await isObsRunning()) return 'close_obs'
    server = switchOnObsServer(file)
  }
  const { port, password } = server
  const isKnown = config.port === port && config.password === password
  try {
    if (isKnown) throw failure
    return await connectTo(
      await updateOBSConfig({ host: config.host, port, password }),
    )
  } catch (error) {
    if (!isRefused(error)) throw error
    return (await isObsRunning()) ? 'wait' : 'open_obs'
  }
}

async function reachObs(maySetUp: boolean): Promise<ObsNeeds | null> {
  if (obsConnection.isConnected()) return null
  const config = await getOBSConfig()
  obsConnection.enableAutoReconnect(true)
  try {
    return await connectTo(config)
  } catch (error) {
    if (!maySetUp || !isLoopbackHostname(config.host)) throw error
    return connectHere(config, error)
  }
}

/**
 * The one way someone connects to OBS, at the saved address. An OBS on this computer needs nothing typed (connectHere):
 * asked again until it answers null (connected), this goes on by itself as the person closes and opens OBS. The first
 * time, Church Hub also connects at start from then on. `maySetUp`: the caller may change the OBS settings; without
 * it, only the saved address is tried.
 */
export async function connectObs({
  maySetUp,
}: {
  maySetUp: boolean
}): Promise<ObsNeeds | null> {
  const needs = await reachObs(maySetUp)
  if (needs === null) await connectAtStartFromNowOn()
  return needs
}
