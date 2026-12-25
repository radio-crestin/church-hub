import { withFeedPort } from './withFeedPort'
import { readBroadcast } from '../store/readBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'

/** The saved output gets its port when it goes somewhere and has none it can use. */
export async function ensureFeedPort(): Promise<void> {
  const { config } = readBroadcast()
  const next = await withFeedPort(config)
  if (next !== config) upsertBroadcast({ config: next })
}
