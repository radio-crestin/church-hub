import { withFeedPorts } from './withFeedPorts'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'

/** The saved output gets its two ports when it goes somewhere and has none yet. */
export async function ensureFeedPorts(): Promise<void> {
  const { config } = readBroadcast()
  const next = await withFeedPorts(config)
  if (next !== config) upsertBroadcast({ config: next })
}
