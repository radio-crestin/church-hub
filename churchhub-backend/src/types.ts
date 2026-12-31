import type { AccountsFactory } from './accounts/Accounts'
import type { LiveRegistry } from './live/types'
import type { SharedScreenHub } from './sharedScreens/types'
import type { OfferBell } from './signal/offerBell'

/** starting: probe pending; enabled: verified; disabled: the probe failed; off: sync not configured. */
export type SyncReadiness = 'starting' | 'enabled' | 'disabled' | 'off'

export interface Bindings {
  YOUTUBE_CLIENT_ID: string
  YOUTUBE_CLIENT_SECRET: string
  YOUTUBE_REDIRECT_URI: string
  YOUTUBE_SCOPE: string
  // Google Drive backup flow — reuses the same Google OAuth client as YouTube
  // (YOUTUBE_CLIENT_ID/SECRET); only the scopes and callback URI differ.
  DRIVE_SCOPE: string
  DRIVE_REDIRECT_URI: string
  COOKIE_ENCRYPTION_KEY: string
  COOKIE_NAME: string
  COOKIE_MAX_AGE: number
  ALLOWED_ORIGINS: string
  SIGNALING_KV: KVNamespace
  /**
   * Live updates of the shared screens (routes/sharedScreens.ts), across
   * replicas. Only the Node runtime has one: without it those routes answer 503.
   */
  SHARED_SCREENS_HUB?: SharedScreenHub
  /** Abuse guard for the shared screens: viewers per IP, writes per channel. */
  SHARED_SCREENS_RATE_LIMITER?: RateLimit
  /** Abuse guard for the churches' videos: calls per IP that read a whole list (routes/churchVideos.ts). */
  VIDEO_LISTS_RATE_LIMITER?: RateLimit
  /**
   * The churches' live presentation state (routes/live.ts), fanned out
   * through the shared screens' hub. Only the Node runtime has one (one per
   * process): without it those routes answer 503.
   */
  LIVE_REGISTRY?: LiveRegistry
  /** Abuse guard for the live state: writes and leases per device, streams per IP. */
  LIVE_RATE_LIMITER?: RateLimit
  /** Abuse guard for the encrypted chat log (routes/chat.ts): calls per device. */
  CHAT_RATE_LIMITER?: RateLimit
  /** The chat log's messages per church, all its devices together. */
  CHAT_CHURCH_RATE_LIMITER?: RateLimit
  /** The chat log's messages per member a minute, all their devices together (the PC: its own). */
  CHAT_USER_RATE_LIMITER?: RateLimit
  /** The chat log's messages per member a day (not the PC's). */
  CHAT_USER_DAILY_RATE_LIMITER?: RateLimit
  /**
   * Wakes a host's held request for offers when a phone leaves one
   * (signal/offerBell.ts). Only the Node runtime has one: without it the
   * host's request answers at once and it keeps polling.
   */
  SIGNAL_OFFER_BELL?: OfferBell
  /**
   * Abuse guard for the signaling relay's unauthenticated writes (offers,
   * and the rooms of released apps), per IP (optional binding).
   */
  SIGNAL_RATE_LIMITER?: RateLimit
  /**
   * Seconds a signaling room stays open after its host was last seen
   * (signal/hostSeen.ts); default 120. Tests shorten it.
   */
  SIGNAL_HOST_SEEN_SECONDS?: string
  /**
   * ICE servers handed to a room's peers (GET /signal/:secret/ice-servers):
   * STUN_URLS replaces the public STUN list; TURN_URLS (comma-separated,
   * e.g. turn:turn.example.org:3478?transport=udp,turns:turn.example.org:443?transport=tcp)
   * with TURN_SECRET (coturn's static-auth-secret) adds a TURN server whose
   * credentials last TURN_TTL_SECONDS (default 8 h). Unset = STUN only.
   */
  STUN_URLS?: string
  TURN_URLS?: string
  TURN_SECRET?: string
  TURN_TTL_SECONDS?: string
  /**
   * This service's public base: an origin, optionally with a path prefix
   * (e.g. https://hub.example.org/api), used for links it hands out (the
   * listener page, the sign-in callbacks) instead of the request's Host.
   * Default: the request's origin.
   */
  PUBLIC_BASE_URL?: string
  /**
   * Node only: other public bases this service also answers on,
   * comma-separated (e.g. an older host clients still call). A request on
   * one gets its links and Google callbacks on it (createHubFetch).
   */
  PUBLIC_BASE_URL_ALIASES?: string
  // Cloud sync (T-171): the bucket (which also holds each church's encrypted
  // state: no database) and the secret. Unset = /sync answers 503.
  /** Hashes device tokens and, derived, encrypts the church states (openssl rand -hex 32). */
  SYNC_SECRET?: string
  /**
   * Node only: where the startup conditional-write probe stands (createSyncGuard).
   * Absent on the Worker, which has no probe, so it reads as ready.
   */
  SYNC_READINESS?: SyncReadiness
  /** Any S3-compatible endpoint, e.g. https://<account>.r2.cloudflarestorage.com */
  S3_ENDPOINT?: string
  S3_BUCKET?: string
  /** 'auto' for R2 (the default), the bucket's region elsewhere. */
  S3_REGION?: string
  S3_ACCESS_KEY_ID?: string
  S3_SECRET_ACCESS_KEY?: string
  /** Public, unlisted read URL of the bucket's root (readers GET from it). */
  S3_PUBLIC_URL?: string
  /** A private bucket for the encrypted church states (default: S3_BUCKET). */
  S3_STATE_BUCKET?: string
  /** Log segments after which the service writes a snapshot (default 40). */
  SYNC_COMPACT_AFTER?: string
  /** The lowest sync format taken (requireSyncFormat). */
  SYNC_LOWEST_FORMAT?: string
  /** The bucket's address in presigned upload URLs, if not S3_ENDPOINT. */
  S3_PRESIGN_ENDPOINT?: string
  /** The most media a church keeps in the bucket, in bytes (default 2 GiB). */
  SYNC_MEDIA_MAX_BYTES?: string
  /** The largest media file a church may upload, in bytes (default 512 MiB). */
  SYNC_MEDIA_MAX_FILE_BYTES?: string
  /**
   * Signing in to Church Hub accounts (src/accounts): better-auth, on the
   * Node runtime only (the Worker has none). BETTER_AUTH_SECRET encrypts
   * its session, state and account cookies (32+ random bytes; optional:
   * unset, one is derived from SYNC_SECRET); Google signs in through the
   * YouTube client (YOUTUBE_CLIENT_*), its callback
   * <base>/sync/owner/callback registered on it.
   */
  BETTER_AUTH_SECRET?: string
  /**
   * The Google callbacks registered on that client, kept from before
   * better-auth (googleRedirectUri): the owner sign-in's (default
   * <base>/sync/owner/callback) and the admin listener's (e.g.
   * http://localhost:8788/admin/callback), each used on its own base.
   */
  OWNER_REDIRECT_URI?: string
  ADMIN_REDIRECT_URI?: string
  /** Set by the Node runtime, never configured: better-auth for a public base. */
  ACCOUNTS?: AccountsFactory
  /**
   * Email sign-in codes (src/accounts/email), sent through Telnyx's Email
   * API: its key, the sender (a domain verified in Telnyx, e.g.
   * no-reply@radiocrestin.ro), at most EMAIL_DAILY_LIMIT emails a day
   * (default 100, the last kept for the one alert to ADMIN_ALERT_EMAIL, an
   * address only the deployment's environment holds). Unset key or sender:
   * no email sign-in. TELNYX_API_URL: a test's stand-in.
   */
  TELNYX_API_KEY?: string
  TELNYX_API_URL?: string
  EMAIL_FROM?: string
  EMAIL_DAILY_LIMIT?: string
  ADMIN_ALERT_EMAIL?: string
  /** Google's endpoints, for a self-hosted test's stand-in (default: Google). */
  GOOGLE_AUTH_URL?: string
  GOOGLE_TOKEN_URL?: string
  GOOGLE_USERINFO_URL?: string
  /**
   * Sign in with Apple, beside Google, for the same sign-ins (better-auth,
   * its callback <base>/accounts/callback/apple registered on the Services
   * ID), and its notifications. The team, the Services ID (the web flow's client id),
   * the app's bundle id (its native sign-in and Apple's server-to-server
   * notifications), and the Sign in with Apple key: its id and its .p8
   * (PEM; `\n` escapes are read as newlines). Unset = Apple answers 503.
   */
  APPLE_TEAM_ID?: string
  APPLE_SERVICES_ID?: string
  APPLE_BUNDLE_ID?: string
  APPLE_KEY_ID?: string
  APPLE_PRIVATE_KEY?: string
  /** Apple's endpoints, for a test's stand-in (default: appleid.apple.com). */
  APPLE_AUTH_URL?: string
  APPLE_KEYS_URL?: string
  APPLE_REVOKE_URL?: string
  /** Abuse guard for registering a church (optional binding). */
  SYNC_RATE_LIMITER?: RateLimit
  /** Abuse guard for churches' public pages, per IP (optional binding). */
  PUBLIC_RATE_LIMITER?: RateLimit
  /**
   * The curated Church Hub Library (T-177): the curators' Google accounts
   * (emails or subs, comma-separated), and the abuse guard on submissions.
   */
  LIBRARY_CURATORS?: string
  /**
   * The build that publishes the libraries Church Hub manages (Resurse
   * Creștine…) writes them with this bearer token, as a curator would.
   */
  LIBRARY_PUBLISH_TOKEN?: string
  LIBRARY_RATE_LIMITER?: RateLimit
  /**
   * Church Hub Cloud backup (free, Google sign-in): a PRIVATE bucket of its
   * own and two secrets. Unset = /backup answers 503. See src/backup/.
   */
  /** Signs the backup tokens and OAuth state (openssl rand -hex 32). */
  BACKUP_SECRET?: string
  /** Derives account ids and account keys; never rotate (openssl rand -hex 32). */
  BACKUP_KEY_SECRET?: string
  BACKUP_S3_ENDPOINT?: string
  /** The bucket's address presigned URLs use, if not BACKUP_S3_ENDPOINT. */
  BACKUP_S3_PRESIGN_ENDPOINT?: string
  BACKUP_S3_BUCKET?: string
  BACKUP_S3_REGION?: string
  BACKUP_S3_ACCESS_KEY_ID?: string
  BACKUP_S3_SECRET_ACCESS_KEY?: string
  /** Free-tier overrides (bytes, counts); defaults in backup/backupSettings. */
  BACKUP_MAX_BYTES?: string
  BACKUP_QUOTA_BYTES?: string
  BACKUP_RETENTION_DAYS?: string
  BACKUP_UPLOADS_PER_DAY?: string
  /** The backup sign-in's callback (default: <this service>/backup/callback). */
  BACKUP_REDIRECT_URI?: string
  /**
   * The admin panel (src/admin), served only by the Node runtime, never on
   * the Worker: on its own listener (ADMIN_PORT, ADMIN_HOST) and at
   * <ADMIN_PUBLIC_BASE>/admin. Who may sign in (and who is a Church Hub
   * super admin on the web app): Google subs and/or verified emails,
   * comma-separated.
   */
  ADMIN_GOOGLE_SUBS?: string
  ADMIN_EMAILS?: string
  /** `debug`: slow paths log how long each of their steps took (debugTimer). */
  LOG_LEVEL?: string
  /**
   * The one public base (PUBLIC_BASE_URL or an alias) the panel is served
   * on, e.g. https://api.example.org; unset: on the admin listener only.
   */
  ADMIN_PUBLIC_BASE?: string
  /**
   * Set by the Node runtime (createHubFetch), never configured: the panel's
   * path on the public base it is served on (e.g. /admin); absent on the
   * admin listener.
   */
  ADMIN_PANEL_PATH?: string
  /**
   * The web app's sign-in page the panel links to ("Open web app"),
   * default: /login on the panel's own host (the hub's web app).
   */
  WEB_APP_URL?: string
  /** Per-IP and per-account abuse guards (optional bindings). */
  BACKUP_RATE_LIMITER?: RateLimit
  BACKUP_ACCOUNT_RATE_LIMITER?: RateLimit
  /** Per-IP limits of POST /feedback, a minute and a day; without both it answers 503. */
  FEEDBACK_RATE_LIMITER?: RateLimit
  FEEDBACK_DAILY_RATE_LIMITER?: RateLimit
}

export interface OAuthState {
  codeVerifier: string
  origin: string
  returnMode: 'postMessage' | 'redirect'
  returnUrl?: string
  createdAt: number
}

export interface GoogleTokenResponse {
  access_token: string
  refresh_token?: string
  expires_in: number
  token_type: string
  scope: string
}

export interface TokenResult {
  accessToken: string
  refreshToken: string
  expiresAt: number
  channelId?: string
  channelName?: string
  /** Connected Google account email (Drive flow). */
  email?: string
}
