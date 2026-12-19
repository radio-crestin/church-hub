import { pickFeedPorts } from './feedPorts'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'

/** An output that goes somewhere gets its two ports once, saved: OBS's inputs keep pointing at them. */
export async function ensureFeedPorts(): Promise<void> {
  const { config } = readBroadcast()
  if (config.output.target === 'none' || config.output.port !== 0) return
  const port = await pickFeedPorts()
  upsertBroadcast({ config: { ...config, output: { ...config.output, port } } })
}
