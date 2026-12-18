import { clearCloudIdentity } from './cloudIdentityStore'
import { withCloudSyncStopped } from './runCloudSyncCycle'
import { upsertSyncConfig } from '../syncConfigStore'

/**
 * Stops syncing with the cloud: forgets the church and its versions, and
 * goes back to the Drive transport, disabled until turned on again. The
 * church's data stays on the service (T-172: recovery by its owner). A
 * cycle under way stops first: it would go on sending to the church.
 */
export function disconnectCloudSync(): Promise<void> {
  return withCloudSyncStopped(async () => {
    await clearCloudIdentity()
    await upsertSyncConfig({
      transport: 'drive',
      syncEnabled: false,
      lastError: null,
    })
  })
}
