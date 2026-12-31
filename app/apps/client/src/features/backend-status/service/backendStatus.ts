import { fetcher } from '~/utils/fetcher'

/** Whether this computer syncs with Church Hub's backend (GET /api/backend/status). */
export interface BackendStatus {
  sync: {
    enabled: boolean
    /** Unix ms since the sync service stopped answering; null while it answers. */
    unreachableSince: number | null
    /** This version is too old to sync: changes wait until it is updated. */
    updateRequired: boolean
    /** Changes wait for the service to end, the first after an update. */
    waitsForService: boolean
    lastSyncAt: number | null
    pendingCount: number
    nextRetryAt: number | null
  }
  relay: {
    /** Remote access is on. */
    enabled: boolean
    unreachableSince: number | null
  }
}

interface ApiResponse<T> {
  data?: T
  error?: string
}

/** Null where it can't be read (a device that isn't this computer). */
export async function getBackendStatus(): Promise<BackendStatus | null> {
  const res = await fetcher<ApiResponse<BackendStatus>>('/api/backend/status')
  return res.data ?? null
}
