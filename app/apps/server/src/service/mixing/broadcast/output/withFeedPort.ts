import { isPortFree } from './isPortFree'
import { broadcastRun } from '../engine/broadcastRun'
import type { BroadcastConfig } from '../types'

/** The ports kept for such use: 49152-65535. */
const FIRST_PORT = 49_152
const PORTS = 16_384

/**
 * Each try is anywhere among them. Windows hands out its free ports in a row and keeps whole blocks of them to itself
 * for UDP alone: asked for one after another, all could be in one.
 */
async function pickFeedPort(): Promise<number> {
  for (let tries = 0; tries < 20; tries++) {
    const port = FIRST_PORT + Math.floor(Math.random() * PORTS)
    if (await isPortFree(port)) return port
  }
  throw new Error('No free port on 127.0.0.1')
}

/**
 * An output that goes somewhere gets a port and keeps it, as OBS's input points at it. While the mix is stopped, one
 * that another program has taken since is given up for a new one.
 */
export async function withFeedPort(
  config: BroadcastConfig,
): Promise<BroadcastConfig> {
  const { target, port } = config.output
  if (target === 'none') return config
  if (port !== 0 && (broadcastRun().running || (await isPortFree(port))))
    return config
  return {
    ...config,
    output: { ...config.output, port: await pickFeedPort() },
  }
}
