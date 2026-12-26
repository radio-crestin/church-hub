import { runCloudSyncCycle } from './cloud/runCloudSyncCycle'
import { driveSyncCycle } from './drive/driveSyncCycle'
import { getSyncConfig, upsertSyncConfig } from './syncConfigStore'
import type { SyncCycleResult } from './types'
import { getDriveService } from '../backup/getDriveService'

let running: Promise<SyncCycleResult> | null = null

/**
 * Runs one sync cycle on the configured transport: the cloud sync service
 * (runCloudSyncCycle) or, as the backup option, the shared Drive library file
 * (driveSyncCycle). A call while a cycle runs waits
 * for it and returns its result; one that `waitsItsTurn` (a sync asked for
 * now) runs its own after it, so what was queued before the call is sent and
 * what the church had is applied when it returns. Failures are recorded on
 * sync_config.lastError for the UI.
 */
export async function runSyncCycle(
  options: { waitsItsTurn?: boolean } = {},
): Promise<SyncCycleResult> {
  if (running && !options.waitsItsTurn) return running
  while (running) await running

  const config = await getSyncConfig()
  if (!config.syncEnabled) return { success: false, skipped: 'disabled' }
  if (config.transport === 'cloud') return runCloudSyncCycle(options)

  const drive = await getDriveService()
  // Another call may have started a cycle while this one read the config.
  if (running) return runSyncCycle(options)
  if (!drive) {
    await upsertSyncConfig({ lastError: 'not_connected' })
    return { success: false, skipped: 'not_connected', error: 'not_connected' }
  }

  running = driveSyncCycle(drive).finally(() => {
    running = null
  })
  return running
}
