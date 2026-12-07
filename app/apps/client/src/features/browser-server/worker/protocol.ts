import type {
  MeshMessage,
  MeshPeer,
} from '../../../../../server/src/service/live-mesh/types'

/**
 * How the page starts the browser server (browserServer.worker.ts) and
 * hears it boot. Once it is ready, the page and the worker speak the
 * tunnel's protocol (remote-access/tunnel), as with the church PC.
 */

/**
 * The user a device writes as and its role, as the sync service answers
 * them (churchhub-backend deviceAccount.ts): a first start signs in with
 * them and shows its pages while the church's library syncs behind.
 */
export interface DeviceAccount {
  user: {
    id: string
    name: string
    roleId: string | null
    isSuperAdmin: boolean
    isActive: boolean
    permissions: string[]
    email?: string | null
  }
  role: { id: string; name: string; permissions: string[] } | null
}

/** The church a joined browser syncs with (its join binding). */
export interface ChurchConnection {
  serviceUrl: string
  churchId: string
  readUrl: string
  /** The device token this browser joined with. */
  token: string
  deviceId: string
  /** The device's user (uuid): who this browser signs in as. */
  userId: string
  /** This browser founded the church just now: it starts it like a new PC. */
  founded?: boolean
  /**
   * The device's account, when the service named it (a backend older than
   * it doesn't): a first start then syncs the library in the background.
   */
  account?: DeviceAccount | null
}

/**
 * guest: the Church Hub library, kept in this browser. demo: the same
 * library, in memory only (fresh on every load, nothing stored, no lock), for
 * the landing page's embedded app (features/demo).
 */
export type StartMessage =
  | { type: 'start'; mode: 'guest' | 'demo' }
  | { type: 'start'; mode: 'church'; church: ChurchConnection }

/**
 * Another page's tunnel to the running server: a display window the app
 * opened (shareServer.ts). It talks over the transferred port.
 */
export interface ConnectMessage {
  type: 'connect'
}

/**
 * Downloads what a church's first start needs (the seed fixtures) into the
 * browser's cache, and nothing else: the sign-in page asks while the
 * account picks its church.
 */
export interface PrefetchMessage {
  type: 'prefetch'
}

/** Deletes a church's database: the church removed this device. */
export interface ForgetMessage {
  type: 'forget'
  churchId: string
}

/**
 * The church's WebRTC mesh runs in the page (a worker has none): what the
 * worker's live sync broadcasts goes to the page (`meshSend`), and what the
 * page's peers sent comes to the worker (`meshReceive`), T-3044.
 */
export interface MeshSendMessage {
  type: 'meshSend'
  message: MeshMessage
}

export interface MeshReceiveMessage {
  type: 'meshReceive'
  message: MeshMessage
  from: MeshPeer
}

/** A first start's steps, shown on the loading screen. */
export type BootStep = 'download' | 'seed' | 'sync' | 'search' | 'save'

export type BootMessage =
  | { type: 'progress'; step: BootStep }
  | {
      type: 'ready'
      /** The signed-in user's session token (sent as X-User-Auth). */
      userToken: string
      /** False when this browser can't keep it (no OPFS): memory only. */
      persistent: boolean
    }
  | { type: 'failed'; message: string }
  | { type: 'forgotten' }
  | { type: 'prefetched' }
  /** The sync service refused this device's token: the church revoked it? */
  | { type: 'revoked' }
  /** The church PC holds the live state: the page moves to the PC (T-3044). */
  | { type: 'pcLive' }
  | MeshSendMessage
