import { createHash, randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { createAccounts } from '../../src/accounts/createAccounts'
import adminListenerApp from '../../src/admin/adminListenerApp'
import backup from '../../src/routes/backup'
import signIn from '../../src/routes/signIn'
import syncOwner from '../../src/routes/syncOwner'
import type { Bindings } from '../../src/types'
import { MemoryS3 } from './memoryS3'
import { memoryKv } from './memoryKv'

export const RETURN_URL = 'http://localhost:4100/api/backup/cloud/callback'
export const OWNER_RETURN_URL = 'http://localhost:4100/api/sync/cloud/owner/callback'
const allow = { limit: async () => ({ success: true }) }
/**
 * What signing in needs besides Google, as production has it: better-auth
 * (its secret derived from SYNC_SECRET, no BETTER_AUTH_SECRET) and the
 * private store it stamps sessions from (the in-memory S3, sealed with
 * SYNC_SECRET).
 */
export const SIGN_IN_ENV = {
  SYNC_SECRET: 'test-sync-secret',
  SIGNALING_KV: memoryKv() as unknown as KVNamespace,
  ACCOUNTS: createAccounts,
  S3_ENDPOINT: 'https://s3.test',
  S3_BUCKET: 'sync',
  S3_REGION: 'us-east-1',
  S3_ACCESS_KEY_ID: 'test-access-key',
  S3_SECRET_ACCESS_KEY: 'test-secret-key',
  S3_PUBLIC_URL: 'https://s3.test/sync',
} as const

/** What a browser would send back of the cookies `responses` set (better-auth's). */
export function cookieJar(...responses: Response[]): string {
  const jar = new Map<string, string>()
  for (const response of responses) {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';')
      const at = pair.indexOf('=')
      const value = pair.slice(at + 1)
      if (/max-age=0/i.test(line) || !value) jar.delete(pair.slice(0, at))
      else jar.set(pair.slice(0, at), value)
    }
  }
  return [...jar].map(([name, value]) => `${name}=${value}`).join('; ')
}

/**
 * The identity token Google's token endpoint hands back; better-auth reads
 * the account from it (unsigned here: it doesn't check one it swapped a
 * code for itself).
 */
function googleIdToken(account: GoogleAccount): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return [
    part({ alg: 'RS256', kid: 'test' }),
    part({ iss: 'https://accounts.google.com', sub: account.sub, email: account.email, email_verified: true, iat: now, exp: now + 3600 }),
    'test-signature',
  ].join('.')
}

export interface GoogleAccount {
  sub: string
  email: string
}

/** The backup service's settings for a test, its store and Google stand-in. */
export function backupEnv(overrides: Partial<Bindings> = {}): Bindings {
  return {
    BACKUP_SECRET: 'test-backup-secret',
    BACKUP_KEY_SECRET: 'test-backup-key-secret',
    BACKUP_S3_ENDPOINT: 'https://s3.test',
    BACKUP_S3_BUCKET: 'backups',
    BACKUP_S3_REGION: 'us-east-1',
    BACKUP_S3_ACCESS_KEY_ID: 'test-access-key',
    BACKUP_S3_SECRET_ACCESS_KEY: 'test-secret-key',
    YOUTUBE_CLIENT_ID: 'test-client',
    YOUTUBE_CLIENT_SECRET: 'test-client-secret',
    GOOGLE_AUTH_URL: 'https://google.test/authorize',
    GOOGLE_TOKEN_URL: 'https://google.test/token',
    GOOGLE_USERINFO_URL: 'https://google.test/userinfo',
    BACKUP_RATE_LIMITER: allow,
    BACKUP_ACCOUNT_RATE_LIMITER: allow,
    ...SIGN_IN_ENV,
    ...overrides,
  } as unknown as Bindings
}

/**
 * The /backup routes with an in-memory S3 and Google behind `fetch`, and
 * the steps a PC takes: sign in, upload, call the API.
 */
export class BackupHarness {
  readonly s3 = new MemoryS3()
  readonly app = new Hono<{ Bindings: Bindings }>()
    .route('/', backup)
    .route('/', syncOwner)
    .route('/', signIn)
  /** The admin listener (the panel and /metrics), as ADMIN_PORT serves it. */
  readonly admin = adminListenerApp
  /**
   * Where adminSignIn and adminApi reach the panel: its base (the panel is
   * at <base>/admin) and what serves it; the admin listener by default.
   */
  panel: { base: string; serve: (request: Request) => Response | Promise<Response> } = {
    base: 'https://admin.test',
    serve: (request) => this.admin.fetch(request, this.env),
  }
  private readonly codes = new Map<string, GoogleAccount>()
  private readonly googleTokens = new Map<string, GoogleAccount>()
  private realFetch = globalThis.fetch
  /** Makes a request fail as a network error would (its message naming the URL). */
  fault: ((url: string) => Error | null) | null = null

  constructor(public env: Bindings = backupEnv()) {}

  install(): void {
    this.realFetch = globalThis.fetch
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init)
      const failure = this.fault?.(request.url)
      if (failure) throw failure
      const { host } = new URL(request.url)
      if (host === 's3.test') return this.s3.handle(request)
      if (host === 'google.test' || host === 'oauth2.googleapis.com') return this.google(request)
      throw new Error(`unexpected fetch to ${host}`)
    }) as typeof fetch
  }

  restore(): void {
    globalThis.fetch = this.realFetch
  }

  private async google(request: Request): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === '/token') {
      const code = new URLSearchParams(await request.text()).get('code') ?? ''
      const account = this.codes.get(code)
      if (!account) return Response.json({ error: 'invalid_grant' }, { status: 400 })
      const token = randomBytes(8).toString('hex')
      this.googleTokens.set(token, account)
      return Response.json({
        access_token: token,
        expires_in: 3600,
        token_type: 'Bearer',
        scope: 'openid email',
        id_token: googleIdToken(account),
      })
    }
    const token = request.headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const account = this.googleTokens.get(token)
    return account
      ? Response.json({ ...account, email_verified: true })
      : new Response(null, { status: 401 })
  }

  request(path: string, init: RequestInit = {}, token?: string) {
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    if (init.body) headers.set('Content-Type', 'application/json')
    return this.app.request(`https://backend.test${path}`, { ...init, headers }, this.env)
  }

  json(path: string, method: string, body: unknown, token?: string) {
    return this.request(path, { method, body: JSON.stringify(body) }, token)
  }

  /** The browser's trip through Google, as the PC starts and ends it. */
  async signIn(account: GoogleAccount, verifier = randomBytes(32).toString('base64url')) {
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    const nonce = randomBytes(18).toString('base64url')
    const start = await this.request(
      `/backup/sign-in?${new URLSearchParams({ returnUrl: RETURN_URL, nonce, challenge })}`
    )
    const google = new URL(start.headers.get('Location') ?? '')
    const code = randomBytes(8).toString('hex')
    this.codes.set(code, account)
    const callback = await this.request(
      `/backup/callback?${new URLSearchParams({ code, state: google.searchParams.get('state') ?? '' })}`
    )
    const back = new URL(callback.headers.get('Location') ?? '')
    const grant = back.searchParams.get('grant') ?? ''
    const response = await this.json('/backup/session', 'POST', { grant, verifier })
    const session = (await response.json()) as {
      accessToken: string
      refreshToken: string
      email: string
    }
    return {
      ...session,
      grant,
      verifier,
      nonce: back.searchParams.get('nonce'),
      sessionStatus: response.status,
    }
  }

  /**
   * The owner's (cloud sync) sign-in through Google, as the PC starts it
   * and a browser follows it (better-auth's callback, then our finish), to
   * the PC (or a web page: `returnUrl`); with a backup challenge, the
   * answer carries a backup grant.
   */
  async ownerSignIn(
    account: GoogleAccount,
    backupChallenge?: string,
    returnUrl = OWNER_RETURN_URL
  ) {
    const nonce = randomBytes(18).toString('base64url')
    const start = await this.request(
      `/sync/owner/sign-in?${new URLSearchParams({
        returnUrl,
        nonce,
        ...(backupChallenge !== undefined && { backupChallenge }),
      })}`
    )
    if (start.status !== 302) return { startStatus: start.status, back: null }
    const google = new URL(start.headers.get('Location') ?? '')
    const code = randomBytes(8).toString('hex')
    this.codes.set(code, account)
    const callback = new URL(google.searchParams.get('redirect_uri') ?? '')
    callback.searchParams.set('code', code)
    callback.searchParams.set('state', google.searchParams.get('state') ?? '')
    const signedIn = await this.request(`${callback.pathname}${callback.search}`, {
      headers: { Cookie: cookieJar(start) },
    })
    const finish = new URL(signedIn.headers.get('Location') ?? '')
    const answer = await this.request(`${finish.pathname}${finish.search}`, {
      headers: { Cookie: cookieJar(start, signedIn) },
    })
    return {
      startStatus: start.status,
      back: new URL(answer.headers.get('Location') ?? ''),
    }
  }

  /** The cookie value set by a response, by name. */
  private static cookie(response: Response, name: string): string | null {
    for (const line of response.headers.getSetCookie()) {
      const match = line.match(new RegExp(`^${name}=([^;]*)`))
      if (match) return match[1]
    }
    return null
  }

  /**
   * A browser following a sign-in `start` to Google as `account`, through
   * `serve`: better-auth's callback, then where it goes on to; with the
   * cookies the browser then holds (better-auth's session).
   */
  async throughGoogle(
    start: Response,
    account: GoogleAccount,
    serve: (request: Request) => Response | Promise<Response>
  ) {
    const google = new URL(start.headers.get('Location') ?? '')
    const code = randomBytes(8).toString('hex')
    this.codes.set(code, account)
    const callback = new URL(google.searchParams.get('redirect_uri') ?? '')
    callback.searchParams.set('code', code)
    callback.searchParams.set('state', google.searchParams.get('state') ?? '')
    const signedIn = await serve(new Request(callback, { headers: { Cookie: cookieJar(start) } }))
    const cookie = cookieJar(start, signedIn)
    const next = await serve(
      new Request(signedIn.headers.get('Location') ?? '', { headers: { Cookie: cookie } })
    )
    return { redirectUri: callback.origin + callback.pathname, signedIn, cookie, next }
  }

  /**
   * An admin's sign-in through Google, as the panel starts it (better-auth
   * on the panel's base, then /admin/finish): the panel's session cookie
   * (null if refused), and the sign-in's own cookies (the web app's session
   * on the same base).
   */
  async adminSignIn(account: GoogleAccount) {
    const { base, serve } = this.panel
    const start = await serve(new Request(`${base}/admin/sign-in`))
    const { redirectUri, signedIn, cookie, next: finish } = await this.throughGoogle(start, account, serve)
    const session = BackupHarness.cookie(finish, '__Secure-chadmin')
    return {
      status: finish.status,
      cookie: session ? `__Secure-chadmin=${session}` : null,
      setCookie: [...signedIn.headers.getSetCookie(), ...finish.headers.getSetCookie()].join('\n'),
      webCookie: cookie,
      redirectUri,
      page: await finish.text(),
    }
  }

  /** A call to the admin API with a session cookie and CSRF token. */
  adminApi(
    path: string,
    init: { method?: string; body?: unknown; cookie?: string | null; csrf?: string; headers?: Record<string, string> } = {}
  ) {
    const { base, serve } = this.panel
    // As the panel's own page sends them (isPanelRequest), unless overridden.
    const headers = new Headers({
      'Sec-Fetch-Site': 'same-origin',
      Referer: `${base}/admin`,
      ...init.headers,
    })
    headers.set('Host', new URL(base).host)
    if (init.cookie) headers.set('Cookie', init.cookie)
    if (init.csrf) headers.set('X-CSRF-Token', init.csrf)
    if (init.body !== undefined) headers.set('Content-Type', 'application/json')
    return serve(
      new Request(`${base}/admin/api${path}`, {
        method: init.method ?? 'GET',
        headers,
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
      })
    )
  }

  /** The SHA-256 (hex) of bytes, as a blob's name. */
  static hashOf(bytes: Uint8Array): string {
    return createHash('sha256').update(bytes).digest('hex')
  }

  /** POST /backup/uploads for a user part, manifest and blobs (sizes only). */
  start(
    token: string,
    user: number | Uint8Array,
    blobs: Uint8Array[] = [],
    manifest = 50
  ) {
    return this.json(
      '/backup/uploads',
      'POST',
      {
        userBytes: typeof user === 'number' ? user : user.length,
        manifestBytes: manifest,
        blobs: blobs.map((blob) => ({ hash: BackupHarness.hashOf(blob), sizeBytes: blob.length })),
        appVersion: '0.2.0',
        keyVersion: 1,
      },
      token
    )
  }

  /**
   * A whole backup as the PC sends it: start, the user part in parts, the
   * manifest and the blobs the service asks for, each through its
   * presigned URL, then complete.
   */
  async upload(token: string, user: Uint8Array, blobs: Uint8Array[] = []) {
    const manifest = new Uint8Array(50).fill(9)
    const started = await this.start(token, user, blobs, manifest.length)
    const { backupId, partSize, partCount, missingBlobs } = (await started.json()) as {
      backupId: string
      partSize: number
      partCount: number
      missingBlobs: string[]
    }
    const numbers = Array.from({ length: partCount }, (_, i) => i + 1)
    const presigned = await this.json(`/backup/uploads/${backupId}/parts`, 'POST', { partNumbers: numbers }, token)
    const { parts } = (await presigned.json()) as { parts: { partNumber: number; url: string }[] }
    for (const part of parts) {
      const start = (part.partNumber - 1) * partSize
      await fetch(part.url, { method: 'PUT', body: user.slice(start, start + partSize) })
    }
    const byHash = new Map(blobs.map((blob) => [BackupHarness.hashOf(blob), blob]))
    const filed = await this.json(`/backup/uploads/${backupId}/files`, 'POST', { files: ['manifest', ...missingBlobs] }, token)
    const { files } = (await filed.json()) as {
      files: { name: string; url: string; headers: Record<string, string> }[]
    }
    for (const file of files) {
      const body = file.name === 'manifest' ? manifest : (byHash.get(file.name) as Uint8Array)
      await fetch(file.url, { method: 'PUT', body, headers: file.headers })
    }
    const done = await this.request(`/backup/uploads/${backupId}/complete`, { method: 'POST' }, token)
    return { backupId, done, missingBlobs }
  }
}
