import type { ChurchProfile } from '../../churchProfile/ChurchProfile'
import type { Bucket } from '../createBucket'
import type { ObjectRef } from '../types'

export interface DeviceRecord {
  id: string
  /** HMAC of the token (hashToken): the token itself is never kept. */
  tokenHash: string
  /** The user whose permissions apply to its writes (none: the server). */
  userId: string | null
  name: string
  isServer: boolean
  createdAt: number
  revokedAt: number | null
  /**
   * The church server only: the installation (one PC's install of the app)
   * holding its token. A restored backup copies the token to another PC;
   * this tells the two apart (T-172). Absent on states written before it.
   */
  installationId?: string | null
  /** The PC's name (its hostname), shown to the other PC on a conflict. */
  installationName?: string | null
  /** Unix seconds the server's installation last called (to the minute). */
  lastSeenAt?: number | null
  /**
   * A device a Church Hub super admin opened (openMemberDevice): the admin's
   * Google account, refused once it leaves the allowlist. Absent otherwise.
   */
  admin?: { googleSub: string; email: string } | null
  /** Unix seconds after which the token is refused (admins' devices). Absent: never. */
  expiresAt?: number | null
}

/** The Google account that owns a church (T-172). */
export interface ChurchOwner {
  /** Google's stable account id (`sub`). */
  googleSub: string
  email: string
  claimedAt: number
}

/**
 * A role as the service checks writes against: kept from the `role`
 * changes (their versions are in `versions`, like every synced row's).
 */
export interface RoleRecord {
  /** The role's sync uuid. */
  id: string
  name: string
  permissions: string[]
}

/** An account, kept from the `user` changes. */
export interface UserRecord {
  /** The user's sync uuid. */
  id: string
  name: string
  roleId: string | null
  isSuperAdmin: boolean
  isActive: boolean
  permissions: string[]
  /**
   * The Google account the user signs in with on the web app (lower case);
   * null or absent: the user can't sign in on the web.
   */
  email?: string | null
}

/**
 * Everything the service knows about one church, kept in the bucket as one
 * encrypted object (`sync-state/<churchId>.bin`, see writeChurch): there is
 * no database. Every change is a compare-and-swap on that object's ETag.
 */
export interface ChurchState {
  schemaVersion: 1
  id: string
  /** The secret half of the public read prefix (churchPrefix). */
  pathSecret: string
  /**
   * Prefixes the church moved away from whose objects are still being
   * deleted (clearStalePrefixes): a revoked device's URLs stop working
   * once they are gone. Absent: none.
   */
  stalePrefixes?: string[]
  /** The last accepted write's seq: every row's version is one of these. */
  seq: number
  /** The latest snapshot, under the current prefix. */
  snapshot: ObjectRef | null
  /** The segments after the snapshot, oldest first (head.json lists them). */
  segments: ObjectRef[]
  /**
   * The latest segments the snapshot holds, kept in the bucket for readers
   * behind it (head.json lists them): they read only what changed since
   * their seq. Absent before delta reads.
   */
  history?: ObjectRef[]
  devices: DeviceRecord[]
  roles: RoleRecord[]
  users: UserRecord[]
  /**
   * `type:uuid` → the seq that last changed the row: negative when that
   * change deleted it.
   */
  versions: Record<string, number>
  /** Null (or absent, before T-172): a guest church nobody owns yet. */
  owner?: ChurchOwner | null
  /** A transfer the owner started: this account accepts it to own it. */
  pendingOwnerEmail?: string | null
  /**
   * The church's name, city, country and slug, as its owner set them
   * (setChurchProfile). Null or absent: not named yet.
   */
  profile?: ChurchProfile | null
  createdAt: number
  updatedAt: number
}

/** Where the service keeps state and publishes, and the key protecting both. */
export interface SyncStore {
  /** The public bucket readers fetch head.json, snapshots and segments from. */
  bucket: Bucket
  /** Where the encrypted church states live: the same bucket, or a private one. */
  states: Bucket
  /** SYNC_SECRET: hashes device tokens and (derived) encrypts the states. */
  secret: string
}
