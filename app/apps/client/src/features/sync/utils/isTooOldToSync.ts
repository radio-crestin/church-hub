import type { SyncStatus } from '../service'

/** The server's code while this version is too old to sync with its church. */
export const UPDATE_REQUIRED = 'update_required'

/** Whether nothing syncs here until the app is updated. */
export const isTooOldToSync = (status: SyncStatus | null | undefined) =>
  status?.lastError === UPDATE_REQUIRED
