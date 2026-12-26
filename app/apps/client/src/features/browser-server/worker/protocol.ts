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
 * How the worker serves the other tabs of this browser that open its
 * database: they talk to it over `channel`, it answers as `leader`
 * (shareWithTabs.ts).
 */
export interface TabSharing {
  channel: string
  leader: string
  /**
   * Another tab ran it until now (it closed, or handed it over): what that
   * one presented stays on the screens.
   */
  takeover: boolean
}

/**
 * guest: the Church Hub library, kept in this browser. demo: the same
 * library, in memory only (fresh on every load, nothing stored, no lock), for
 * the landing page's embedded app (features/demo). `tabs`: the browser's
 * other tabs of this database use this server too.
 */
export type StartMessage = (
  | { type: 'start'; mode: 'guest' | 'demo' }
  | { type: 'start'; mode: 'church'; church: ChurchConnection }
) & { tabs?: TabSharing }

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

/**
 * The page that started the server is on screen, its loading page gone:
 * what a guest's or the demo's database still lacks downloads from now
 * on, so it never takes the link from the page's own code (fillLibrary).
 */
export interface ShownMessage {
  type: 'shown'
}

/** Deletes a church's database: the church removed this device. */
export interface ForgetMessage {
  type: 'forget'
  churchId: string
}

/**
 * Lets the database go (another tab takes the server over): its connection
 * closed and its files released, then the page ends the worker.
 */
export interface StopMessage {
  type: 'stop'
}

/**
 * Sends the church the edits made here that didn't go up yet: the page is
 * about to leave this server for the church PC (`sent` answers).
 */
export interface SendUnsentMessage {
  type: 'sendUnsent'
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
export type BootStep = 'seed' | 'sync' | 'search' | 'save'

/** What the server tells every tab using it, the one running it too. */
export type ServerEvent =
  | { type: 'progress'; step: BootStep }
  /** The sync service refused this device's token: the church revoked it? */
  | { type: 'revoked' }
  /** The church PC holds the live state: the page moves to the PC (T-3044). */
  | { type: 'pcLive' }

export type BootMessage =
  | ServerEvent
  | {
      type: 'ready'
      /** The signed-in user's session token (sent as X-User-Auth). */
      userToken: string
      /** False when this browser can't keep it (no OPFS): memory only. */
      persistent: boolean
    }
  /** `otherTab`: another tab holds the database's files and can't share them. */
  | { type: 'failed'; message: string; otherTab: boolean }
  /** Answers `sendUnsent`; `done` false: some edits are still only here. */
  | { type: 'sent'; done: boolean }
  /** `done` false: another tab holds the database; it is left for later. */
  | { type: 'forgotten'; done: boolean }
  | { type: 'prefetched' }
  | { type: 'stopped' }
  | MeshSendMessage

/**
 * What a database's tabs and its server's worker say over their
 * BroadcastChannel (shareWithTabs.ts): `tab` is a tab's id, `leader` the
 * server's (a new one each time a tab starts it).
 */
export type TabMessage =
  /** A tab asks the server for a session of its own. */
  | { type: 'hello'; tab: string }
  | {
      type: 'welcome'
      leader: string
      tab: string
      session: string
      userToken: string
    }
  /** The tunnel's protocol, between a tab's session and the server. */
  | {
      type: 'toLeader'
      leader: string
      tab: string
      session: string
      text: string
    }
  | {
      type: 'toTab'
      leader: string
      tab: string
      session: string
      text: string
    }
  /** The tab leaves its session (it takes the server over, or moves on). */
  | { type: 'bye'; leader: string; tab: string; session: string }
  /** The server has no such session (it ended): hello again. */
  | { type: 'gone'; leader: string; tab: string; session: string }
  /** The server runs: tabs not using it yet say hello. */
  | { type: 'ready'; leader: string }
  | { type: 'event'; leader: string; event: ServerEvent }
  /** A tab checks the server still answers (its tab may be asleep). */
  | { type: 'ping'; leader: string; tab: string; id: number }
  | { type: 'pong'; leader: string; tab: string; id: number }
  /** A visible tab asks the hidden one running the server to hand it over. */
  | { type: 'claim'; tab: string }
  /** The server stopped for `tab`, which takes the lock and starts it. */
  | { type: 'released'; leader: string; tab: string }
  /** A tab asks the one running the server to do something for it. */
  | { type: 'ask'; tab: string; id: number; kind: string }
  | { type: 'answer'; tab: string; id: number; value?: unknown; error?: string }
