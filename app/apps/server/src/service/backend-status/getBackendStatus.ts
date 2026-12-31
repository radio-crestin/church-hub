import { unreachableSince } from '../backend'
import { getRemoteAccessSettings } from '../remote-access'
import {
  getSyncStatus,
  nextSyncRetryAt,
  UPDATE_REQUIRED,
  waitsForService,
} from '../sync'

/**
 * Whether Church Hub's backend answers this computer, for the quiet "not
 * synced" indicator: everything else works the same either way.
 */
export interface BackendStatus {
  sync: {
    enabled: boolean
    /** Since when the sync service hasn't answered; null while it does. */
    unreachableSince: number | null
    /** This version is too old to sync: edits wait until it is updated. */
    updateRequired: boolean
    /** Changes wait for the service to end, the first after an update. */
    waitsForService: boolean
    lastSyncAt: number | null
    /** Local changes waiting to go out. */
    pendingCount: number
    /** When the next try is due; null when the last one went through. */
    nextRetryAt: number | null
  }
  relay: {
    /** Remote access is on: phones away from the church meet on the relay. */
    enabled: boolean
    unreachableSince: number | null
  }
}

export async function getBackendStatus(): Promise<BackendStatus> {
  const sync = await getSyncStatus()
  const remoteAccess = getRemoteAccessSettings()
  return {
    sync: {
      enabled: sync.enabled && sync.connected,
      unreachableSince: sync.enabled ? unreachableSince('sync') : null,
      updateRequired: sync.enabled && sync.lastError === UPDATE_REQUIRED,
      waitsForService:
        sync.enabled && waitsForService() && sync.pendingCount > 0,
      lastSyncAt: sync.lastSyncAt,
      pendingCount: sync.pendingCount,
      nextRetryAt: nextSyncRetryAt(),
    },
    relay: {
      enabled: remoteAccess.enabled,
      unreachableSince: remoteAccess.enabled ? unreachableSince('relay') : null,
    },
  }
}
