import { randomUUID } from 'node:crypto'
import {
  type Browser,
  devices,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import { waitForApp } from './helpers/web-app'
import { signInOnWeb } from './helpers/web-sign-in'

/**
 * Opening a church from the web app's sign-in on a bucket as slow as
 * production's (~150 ms per request): back from Google, a member's only
 * church opens on three calls to the backend (the kept sign-in, the
 * church list, its device); a church picked in the church menu, on one
 * (its device). The app then starts, never asking again what those calls
 * already answered. Each phase's time is printed from the Performance
 * marks the app sets (markStep). Against the self-hosted backend, Google
 * and the bucket stood in for.
 */

const STORE_LATENCY_MS = 150
const ADMIN = { sub: 'google-speed-admin', email: 'speed.admin@example.com' }
const OWNER = { sub: 'google-speed-owner', email: 'speed.owner@example.com' }
const MEMBER = { sub: 'google-speed-member', email: 'speed.member@example.com' }
const RUN = Date.now()
const CHURCH = `E2E Speed Church ${RUN}`

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()

/** Each phase, from the mark it starts at to the one it ends at. */
const PHASES: [string, string, string][] = [
  ['church list', 'churches-requested', 'churches-listed'],
  ['device', 'device-requested', 'device-created'],
  ['join', 'device-created', 'joined'],
  ['page load', 'joined', 'app-start'],
  ['session', 'app-start', 'session-opened'],
  ['church PC', 'session-opened', 'pc-tried'],
  ['server: start', 'pc-tried', 'server-download'],
  ['server: download', 'server-download', 'server-seed'],
  ['server: seed', 'server-seed', 'server-sync'],
  ['server: sync', 'server-sync', 'server-search'],
  ['server: search', 'server-search', 'server-save'],
  ['server: save', 'server-save', 'server-ready'],
  ['app', 'server-ready', 'app-loaded'],
  ['pick → app', 'device-requested', 'app-loaded'],
  ['sign-in → app', 'churches-requested', 'app-loaded'],
]

const user = (name: string, data: Record<string, unknown> = {}) => {
  const uuid = randomUUID()
  const now = Math.floor(Date.now() / 1000)
  return {
    type: 'user',
    uuid,
    op: 'upsert',
    author: null,
    baseVersion: 0,
    data: {
      uuid,
      name,
      isActive: 1,
      isSuperAdmin: 0,
      roleUuid: null,
      email: '',
      permissions: ['songs.view'],
      createdAt: now,
      updatedAt: now,
      ...data,
    },
  }
}

async function call(path: string, init: RequestInit & { token?: string }) {
  const response = await fetch(`${service.url}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.token && { Authorization: `Bearer ${init.token}` }),
    },
  })
  const body = await response.json()
  expect(response.ok, `${path}: ${JSON.stringify(body)}`).toBe(true)
  return body
}

/**
 * A page signed in as `account`, recording every mark (with its time
 * since the epoch, across the page loads) and every call to the backend.
 */
async function signedIn(browser: Browser, account: typeof ADMIN) {
  google.account = account
  const context = await browser.newContext({
    ...devices['Pixel 7'],
    locale: 'en-US',
  })
  const marks = new Map<string, number>()
  await context.exposeBinding(
    '__churchHubMark',
    (_source, name: string, at: number) => {
      if (name.startsWith('church-hub:'))
        marks.set(name.slice('church-hub:'.length), at)
    },
  )
  await context.addInitScript(() => {
    const report = (
      window as unknown as Record<string, (name: string, at: number) => void>
    ).__churchHubMark
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        void report(entry.name, performance.timeOrigin + entry.startTime)
      }
    }).observe({ type: 'mark', buffered: true })
  })
  const page = await context.newPage()
  const calls: { at: number; call: string }[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    // Google's answer, back on the web app's /login.
    if (request.url().startsWith(publicApp.url) && url.pathname === '/login') {
      calls.push({ at: Date.now(), call: 'RETURN' })
    }
    if (!request.url().startsWith(service.url)) return
    const path = url.pathname.replace(/[\w-]{16,}/g, ':id')
    calls.push({ at: Date.now(), call: `${request.method()} ${path}` })
  })
  return { context, page, marks, calls }
}

/** Prints each phase's time; the phases a start skipped are left out. */
function report(title: string, marks: Map<string, number>) {
  const rows = PHASES.flatMap(([phase, from, to]) => {
    const start = marks.get(from)
    const end = marks.get(to)
    return start && end
      ? [`${phase.padEnd(18)} ${Math.round(end - start)} ms`]
      : []
  })
  process.stdout.write(`\n${title}\n${rows.join('\n')}\n`)
  test.info().annotations.push({ type: title, description: rows.join('; ') })
}

/** The calls to the backend that matter here: not the app's own sync, nor its live channel. */
const startCalls = (calls: { call: string }[]) =>
  calls
    .map(({ call }) => call)
    .filter(
      (call) =>
        !call.includes('/changes') &&
        !call.includes('/media') &&
        !call.includes(' /live/'),
    )

/** Picks the church: the calls that makes to the backend until the app runs. */
async function open(
  page: Page,
  calls: { at: number; call: string }[],
  church: Locator,
) {
  await church.waitFor()
  const picked = Date.now()
  await church.click()
  await waitForApp(page)
  return startCalls(calls.filter(({ at }) => at >= picked))
}

test.describe('Opening a church from the web sign-in', () => {
  test.setTimeout(240_000)

  test.beforeAll(async () => {
    test.setTimeout(300_000)
    await s3.start()
    await google.start()
    await service.start(s3.endpoint, {
      ...google.serviceEnv,
      BACKUP_SECRET: 'e2e-speed-backup-secret',
      BACKUP_KEY_SECRET: 'e2e-speed-backup-key-secret',
      BACKUP_S3_ENDPOINT: s3.endpoint,
      BACKUP_S3_BUCKET: 'church-hub-backups',
      BACKUP_S3_REGION: 'us-east-1',
      BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
      BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
      ALLOWED_ORIGINS: publicApp.url,
      ADMIN_EMAILS: ADMIN.email,
      LOG_LEVEL: 'debug',
    })
    await publicApp.start()
    const registered = await call('/sync/churches', {
      method: 'POST',
      body: JSON.stringify({
        name: CHURCH,
        ownerTicket: mintOwnerTicket(OWNER),
      }),
    })
    await call(`/sync/churches/${registered.churchId}/changes`, {
      method: 'POST',
      token: registered.serverToken,
      body: JSON.stringify({
        changes: [
          user('E2E Pastor', { isSuperAdmin: 1, permissions: [] }),
          user('E2E Singer', { email: MEMBER.email }),
        ],
      }),
    })
    s3.latencyMs = STORE_LATENCY_MS
  })

  test.afterAll(async () => {
    const timings = service.log
      .split('\n')
      .filter((line) => line.includes('[timing]'))
    process.stdout.write(`${timings.join('\n')}\n`)
    await publicApp.stop()
    await service.dispose()
    await google.stop()
    await s3.stop()
  })

  test('back from Google, a member’s only church opens on three calls', async ({
    browser,
  }) => {
    const { context, page, marks, calls } = await signedIn(browser, MEMBER)
    await page.goto(`${publicApp.url}/present?signin`)
    await waitForApp(page)
    report('member', marks)
    const returned = calls.findIndex(({ call }) => call === 'RETURN')
    expect(returned).toBeGreaterThan(-1)
    expect(startCalls(calls.slice(returned + 1))).toEqual([
      'POST /sync/member/session/refresh',
      'GET /sync/member/churches',
      'POST /sync/member/churches/:id/devices',
    ])
    await context.close()
  })

  test('a super admin opens a church the same way, audited', async ({
    browser,
  }) => {
    const { context, page, marks, calls } = await signedIn(browser, ADMIN)
    // Back from Google: the church menu, open on every church.
    await signInOnWeb(page, publicApp.url)
    const made = await open(
      page,
      calls,
      page
        .getByTestId('church-menu-panel')
        .getByTestId('church-menu-church')
        .filter({ hasText: CHURCH }),
    )
    report('super admin', marks)
    expect(made).toEqual(['POST /sync/member/churches/:id/devices'])
    await context.close()
  })
})
