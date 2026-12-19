import { broadcastRun } from './broadcastRun'
import { callBroadcast } from './callBroadcast'
import { upsertBroadcast } from '../store/upsertBroadcast'
import type { BroadcastConfig } from '../types'

/** The deferred rebuild of a structural change answers within this. */
const APPLY_TIMEOUT_MS = 35_000

/**
 * A new setup: the running mix takes it (values at once, smoothed; a new
 * graph built aside and swapped in between two blocks), then it is saved.
 * Not saved when the engine refuses it.
 */
export async function syncBroadcast(config: BroadcastConfig): Promise<void> {
  if (broadcastRun().running) {
    await callBroadcast('apply', { config }, APPLY_TIMEOUT_MS)
  }
  upsertBroadcast({ config })
}
