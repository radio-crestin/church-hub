import { upsertSyncConfig } from './syncConfigStore'
import { markReachable } from '../backend'

/** A cycle went through: the sync service answers and nothing waits on it. */
export async function recordSyncSuccess(): Promise<void> {
  markReachable('sync')
  await upsertSyncConfig({ lastSyncAt: Date.now(), lastError: null })
}
