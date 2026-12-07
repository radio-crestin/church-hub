import { readChurchProfile } from './cloud/church-profile/readChurchProfile'
import type { ChurchProfile } from './cloud/church-profile/types'
import { getCloudIdentity } from './cloud/cloudIdentityStore'
import { getPublicAppUrl } from './cloud/getPublicAppUrl'
import { isOwnerSessionCaller } from './cloud/isOwnerSessionCaller'
import { getOwnerSession } from './cloud/ownerSession'
import { getServerConflict, type ServerConflict } from './cloud/serverConflict'
import { getSyncConfig, type SyncTransport } from './syncConfigStore'
import { getRawDatabase } from '../../db'
import type { RequestContext } from '../../middleware/types'
import { getDriveAuth } from '../backup/driveAuthStore'

export interface SyncStatus {
  enabled: boolean
  /** The cloud sync service, or Google Drive as the backup option. */
  transport: SyncTransport
  /**
   * True when the transport can sync: a church on the sync service (cloud),
   * or a connected Google Drive account (shared with backups).
   */
  connected: boolean
  /** This server's church on the sync service, when connected. */
  cloud: {
    churchId: string
    serviceUrl: string
    seq: number
    /** The Google account owning it; null for a guest church. */
    ownerEmail: string | null
    /** Another PC holds this church's token: the user picks which keeps it. */
    serverConflict: ServerConflict | null
    /** Its name, city, country and page address; null until named. */
    profile: ChurchProfile | null
  } | null
  /** The owner signed in on this PC (an hour), for owner actions. */
  /** `yours`: the caller signed in for it; the owner actions are theirs alone. */
  ownerSession: { email: string; expiresAt: number; yours: boolean } | null
  accountEmail: string | null
  pollIntervalMinutes: number
  lastSyncAt: number | null
  lastError: string | null
  /** Local changes not yet uploaded to Drive. */
  pendingCount: number
  /** Changes applied from other devices the user has not reviewed yet. */
  unseenUpdatesCount: number
  /** The web app churches' pages are on (`<webAppUrl>/<slug>`), and its sign-in (`/login`). */
  webAppUrl: string
}

/** Aggregated sync state for the settings UI and the sync indicator. */
export async function getSyncStatus(
  context: RequestContext | null = null,
): Promise<SyncStatus> {
  const config = await getSyncConfig()
  const auth = await getDriveAuth()
  const identity = await getCloudIdentity()
  const session = getOwnerSession()
  const db = getRawDatabase()

  const pending = db
    .query<{ count: number }, []>('SELECT COUNT(*) AS count FROM sync_pending')
    .get()
  const unseen = db
    .query<{ count: number }, []>(
      'SELECT COUNT(*) AS count FROM sync_updates WHERE seen = 0',
    )
    .get()

  return {
    enabled: config.syncEnabled,
    transport: config.transport,
    connected: config.transport === 'cloud' ? identity !== null : auth !== null,
    cloud: identity
      ? {
          churchId: identity.churchId,
          serviceUrl: identity.serviceUrl,
          seq: identity.seq,
          ownerEmail: identity.ownerEmail,
          serverConflict: getServerConflict(),
          profile: readChurchProfile(identity),
        }
      : null,
    ownerSession: session && {
      email: session.email,
      expiresAt: session.expiresAt,
      yours: isOwnerSessionCaller(context),
    },
    accountEmail: auth?.email ?? null,
    pollIntervalMinutes: config.pollIntervalMinutes,
    lastSyncAt: config.lastSyncAt,
    lastError: config.lastError,
    pendingCount: pending?.count ?? 0,
    unseenUpdatesCount: unseen?.count ?? 0,
    webAppUrl: getPublicAppUrl(),
  }
}
