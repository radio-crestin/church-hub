import type { ChurchProfile } from '~/features/church-profile/service/churchProfile'
import { fetcher } from '~/utils/fetcher'

export type SyncEntityType =
  | 'song'
  | 'song_category'
  | 'song_group'
  | 'schedule'
  | 'song_tag'
  | 'song_bookmark'
  | 'song_bookmark_note'
  | 'bible_bookmark'
  | 'bible_bookmark_note'
  | 'music_playlist'
  | 'setting'
  | 'role'
  | 'user'
  | 'chord_version'
  | 'user_chord_choice'

/** `rejected`: a change made here the sync service refused, put back. */
export type SyncChangeKind =
  | 'added'
  | 'updated'
  | 'removed'
  | 'conflict'
  | 'two_versions'
  | 'rejected'

/** Another PC holds this church's token (a backup restored there). */
export interface CloudServerConflict {
  otherPcName: string | null
  /** Unix SECONDS the other PC last called the sync service. */
  otherPcLastSeenAt: number | null
}

/** This server's church on the cloud sync service. */
export interface CloudSyncInfo {
  churchId: string
  serviceUrl: string
  seq: number
  /** The Google account owning the church; null for a guest church. */
  ownerEmail: string | null
  serverConflict: CloudServerConflict | null
  /** Its name, city, country and public page; null until the owner names it. */
  profile: ChurchProfile | null
}

export interface SyncStatus {
  enabled: boolean
  /** The cloud sync service, or Google Drive as the backup option. */
  transport: 'drive' | 'cloud'
  cloud: CloudSyncInfo | null
  /**
   * The owner signed in on this PC (for an hour). `yours`: this user signed
   * in for it; another user's session acts for them alone.
   */
  ownerSession: { email: string; expiresAt: number; yours: boolean } | null
  /** The transport can sync: a church on the sync service, or a Google account. */
  connected: boolean
  accountEmail: string | null
  pollIntervalMinutes: number
  /** Unix ms of the last completed sync cycle. */
  lastSyncAt: number | null
  lastError: string | null
  /** Local changes not yet pushed to Drive. */
  pendingCount: number
  /** Remote changes applied locally and not yet reviewed. */
  unseenUpdatesCount: number
  /** The web app churches' pages are on (`<webAppUrl>/<slug>`), and its sign-in. */
  webAppUrl: string
}

/** The owner's session on this PC when this user signed in for it, else null. */
export const yourOwnerSession = (status: Pick<SyncStatus, 'ownerSession'>) =>
  status.ownerSession?.yours ? status.ownerSession : null

/** The owner signed in on this PC, but as another user: they alone may act. */
export const ownerSessionElsewhere = (
  status: Pick<SyncStatus, 'ownerSession'>,
) => Boolean(status.ownerSession && !status.ownerSession.yours)

export interface SyncConfig {
  syncEnabled: boolean
  pollIntervalMinutes: number
  lastSyncAt: number | null
  lastError: string | null
}

export interface SyncNowResult {
  success: boolean
  skipped?:
    | 'disabled'
    | 'not_connected'
    | 'no_changes'
    | 'stopped'
    | 'after_service'
  /** Number of remote changes applied locally. */
  applied?: number
  /** Whether local changes were pushed to Drive. */
  pushed?: boolean
  error?: string
}

export interface SyncUpdate {
  id: number
  entityType: SyncEntityType
  entityUuid: string
  localId: number | null
  changeKind: SyncChangeKind
  title: string
  /** Unix SECONDS (not ms). */
  occurredAt: number
  seen: boolean
  /** Human-readable device name (hostname) the change was made on. */
  sourceDevice: string | null
  /** For `rejected`: the permission its author lacked. */
  detail: string | null
}

export interface SyncPendingEntry {
  entityType: SyncEntityType
  entityUuid: string
  localId: number | null
  title: string
  /** Unix SECONDS (not ms). */
  queuedAt: number
}

interface ApiResponse<T> {
  data?: T
  error?: string
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const res = await fetcher<ApiResponse<SyncStatus>>('/api/sync/status')
  if (!res.data) {
    throw new Error(res.error || 'Failed to load sync status')
  }
  return res.data
}

export async function getSyncConfig(): Promise<SyncConfig> {
  const res = await fetcher<ApiResponse<SyncConfig>>('/api/sync/config')
  if (!res.data) {
    throw new Error(res.error || 'Failed to load sync settings')
  }
  return res.data
}

export async function updateSyncConfig(
  patch: Partial<Pick<SyncConfig, 'syncEnabled' | 'pollIntervalMinutes'>>,
): Promise<SyncConfig> {
  const res = await fetcher<ApiResponse<SyncConfig>>('/api/sync/config', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  })
  if (!res.data) {
    throw new Error(res.error || 'Failed to update sync settings')
  }
  return res.data
}

/** A full sync cycle downloads/uploads library data, which can take a while. */
const SYNC_NOW_TIMEOUT_MS = 5 * 60 * 1000

export async function syncNow(): Promise<SyncNowResult> {
  const res = await fetcher<ApiResponse<SyncNowResult>>('/api/sync/now', {
    method: 'POST',
    timeout: SYNC_NOW_TIMEOUT_MS,
  })
  if (!res.data) {
    return { success: false, error: res.error }
  }
  return res.data
}

export async function getSyncUpdates(unseenOnly = true): Promise<SyncUpdate[]> {
  const res = await fetcher<ApiResponse<{ updates: SyncUpdate[] }>>(
    `/api/sync/updates${unseenOnly ? '?unseenOnly=true' : ''}`,
  )
  if (!res.data) {
    throw new Error(res.error || 'Failed to load sync updates')
  }
  return res.data.updates
}

/** Local changes queued for upload: the counts and the newest few. */
export interface SyncPendingSummary {
  total: number
  /** Queued changes per kind; kinds with none are left out. */
  counts: Partial<Record<SyncEntityType, number>>
  /** The newest `limit` changes, newest first. */
  pending: SyncPendingEntry[]
}

/**
 * How many local changes wait to upload, per kind, and the newest `limit` of
 * them (the server lists at most 100). Deletions are not counted.
 */
export async function getSyncPending(
  limit: number,
): Promise<SyncPendingSummary> {
  const res = await fetcher<ApiResponse<SyncPendingSummary>>(
    `/api/sync/pending?limit=${limit}`,
  )
  if (!res.data) {
    throw new Error(res.error || 'Failed to load pending sync changes')
  }
  return res.data
}

/** Marks the given update entries seen; with no ids, marks all of them. */
export async function markSyncUpdatesSeen(
  ids?: number[],
): Promise<{ markedSeen: number }> {
  const res = await fetcher<ApiResponse<{ markedSeen: number }>>(
    '/api/sync/updates/seen',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ids ? { ids } : {}),
    },
  )
  if (!res.data) {
    throw new Error(res.error || 'Failed to mark sync updates seen')
  }
  return res.data
}
