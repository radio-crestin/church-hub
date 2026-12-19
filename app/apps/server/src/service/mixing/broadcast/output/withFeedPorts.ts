import { pickFeedPorts } from './feedPorts'
import type { BroadcastConfig } from '../types'

/** An output that goes somewhere gets its two ports once: OBS's inputs keep pointing at them. */
export async function withFeedPorts(
  config: BroadcastConfig,
): Promise<BroadcastConfig> {
  if (config.output.target === 'none' || config.output.port !== 0) return config
  const port = await pickFeedPorts()
  return { ...config, output: { ...config.output, port } }
}
