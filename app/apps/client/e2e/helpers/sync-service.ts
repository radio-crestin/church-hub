import { execFile } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

import { BACKEND_DIR } from './backend-dependencies'
import { type BackendProcess, startBackendProcess } from './backend-process'
import { SYNC_SERVICE_PORT } from '../../playwright.config'

const READY_LINE = /\[server\] Church Hub backend listening/
/**
 * /sync answers 503 not_configured until the startup probe has checked the
 * bucket's conditional writes (createSyncGuard): ready once it passed.
 */
const SYNC_READY_LINE = /\[sync\] conditional writes verified/
const SYNC_DISABLED_LINE = /sync disabled/

/** The bucket the service writes to, on the spec's fake S3. */
export const SYNC_BUCKET = 'church-hub-sync'

/**
 * churchhub-backend, self-hosted on Bun the way a church would run it
 * (its Node entry), with the spec's S3 stand-in as its only storage: the
 * public bucket, holding each church's encrypted state too (no database).
 */
/** The service's SYNC_SECRET in every spec. */
const SYNC_SECRET = 'e2e-sync-secret'
/** Sends better-auth's calls to Google's and Apple's fixed addresses to the stand-ins. */
const FETCH_SHIM = fileURLToPath(
  new URL('./backend-fetch-shim.ts', import.meta.url),
)

/**
 * An owner ticket for a Google account, signed as the service signs them
 * (churchhub-backend/src/sync/owner/ownerTicket.ts), for a spec acting as
 * another owner without a trip through the sign-in.
 */
export function mintOwnerTicket(account: { sub: string; email: string }) {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const payload = Buffer.from(
    JSON.stringify({ sub: account.sub, email: account.email, exp }),
  ).toString('base64url')
  const signature = createHmac('sha256', SYNC_SECRET)
    .update(`owner-ticket:${payload}`)
    .digest('hex')
  return `cho_${payload}.${signature}`
}

export class SyncService {
  readonly url = `http://127.0.0.1:${SYNC_SERVICE_PORT}`
  private process: BackendProcess | undefined
  private env: Record<string, string> = {}

  get log(): string {
    return this.process?.log() ?? ''
  }

  /** `s3Endpoint`: the fake S3's address; it is also the public read URL. */
  async start(s3Endpoint: string, env: Record<string, string> = {}) {
    this.env = {
      PORT: String(SYNC_SERVICE_PORT),
      HOST: '127.0.0.1',
      // No BETTER_AUTH_SECRET, as production: better-auth's is derived from SYNC_SECRET.
      SYNC_SECRET,
      S3_ENDPOINT: s3Endpoint,
      S3_BUCKET: SYNC_BUCKET,
      S3_REGION: 'us-east-1',
      S3_ACCESS_KEY_ID: 'e2e-access-key',
      S3_SECRET_ACCESS_KEY: 'e2e-secret-key',
      S3_PUBLIC_URL: `${s3Endpoint}/${SYNC_BUCKET}`,
      // Every spec registers its churches from 127.0.0.1.
      SYNC_RATE_LIMIT_PER_MINUTE: '1000',
      ...env,
    }
    // Held before it is ready: dispose() stops it even mid-boot.
    this.process = startBackendProcess('src/node/server.ts', this.env, {
      ready: [READY_LINE, SYNC_READY_LINE],
      failed: SYNC_DISABLED_LINE,
      preload: FETCH_SHIM,
    })
    await this.process.ready
  }

  /**
   * Runs one of the service's scripts (churchhub-backend/scripts) on its
   * storage, with the settings it was started with; what it printed. Not
   * blocking: the spec's fake S3 answers it from this process.
   */
  async runScript(script: string, args: string[]): Promise<string> {
    const { stdout } = await promisify(execFile)(
      process.platform === 'win32' ? 'bun.exe' : 'bun',
      [`scripts/${script}`, ...args],
      {
        cwd: BACKEND_DIR,
        env: { ...process.env, ...this.env },
        timeout: 30_000,
      },
    )
    return stdout
  }

  async dispose(): Promise<void> {
    const process = this.process
    this.process = undefined
    await process?.stop()
  }
}
