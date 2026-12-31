import { getSyncConfig, upsertSyncConfig } from './syncConfigStore'
import { UPDATE_REQUIRED } from './syncFormat'
import { announceBackendStatus, markReachable } from '../backend'

/** A cycle went through: the sync service answers and nothing waits on it. */
export async function recordSyncSuccess(): Promise<void> {
  markReachable('sync')
  const { lastError } = await getSyncConfig()
  await upsertSyncConfig({ lastSyncAt: Date.now(), lastError: null })
  if (lastError === UPDATE_REQUIRED) announceBackendStatus()
}
