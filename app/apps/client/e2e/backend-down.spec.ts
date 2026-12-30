import {
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { BackendSwitch } from './helpers/backend-switch'
import { ExtraServer } from './helpers/extra-server'
import { FakeS3 } from './helpers/fake-s3'
import { freePort } from './helpers/free-port'
import { LAN_HOST } from './helpers/lan-address'
import { openPairedPhone } from './helpers/paired-phone'
import { SyncService } from './helpers/sync-service'
import { checksTimingBudgets } from './helpers/timing-budgets'

/**
 * Church Hub's backend (the cloud sync service, the signaling relay, the
 * sign-ins) down, hanging or failing never interrupts the church: the
 * desktop server starts and answers as fast as ever, presenting works,
 * phones on the church Wi-Fi connect directly, and all the app shows is a
 * quiet "Changes not synced" row. When the backend is back, the changes
 * kept meanwhile go out once and phones away from the church reach the
 * computer over WebRTC again.
 */

// The LAN stand-in's name (lan-address.ts), and real WebRTC addresses for
// the phone away from the church (remote-access.spec.ts).
test.use({
  launchOptions: {
    args: [
      `--host-resolver-rules=MAP ${LAN_HOST} 127.0.0.1`,
      '--disable-features=WebRtcHideLocalIpsWithMdns',
    ],
  },
})

/** A page or API call that answers slower than this waited on something. */
const FAST_MS = 2000
/** Everything the app's pages read, none of it from the backend. */
const PAGE_READS = [
  '/api/songs?limit=10&offset=0',
  '/api/schedules',
  '/api/bible/translations',
  '/api/settings/app_settings',
  '/api/screens',
  '/api/presentation/state',
  '/api/users',
  '/api/remote-access',
  '/api/sync/status',
  '/api/backend/status',
  '/api/backup/cloud/status',
]
/** The computer's address on the church Wi-Fi, out of reach (a phone away). */
const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'

const s3 = new FakeS3()
const service = new SyncService()
const server = new ExtraServer()
let backend: BackendSwitch
let serverEnv: Record<string, string>
let lanUrl = ''
let api: APIRequestContext
let desktop: BrowserContext
let room: { secret: string; relay: string }

interface BackendStatus {
  sync: {
    unreachableSince: number | null
    pendingCount: number
    lastSyncAt: number | null
  }
  relay: { unreachableSince: number | null }
}

async function backendStatus(): Promise<BackendStatus> {
  return (await (await api.get('/api/backend/status')).json()).data
}

/** The page reads and a presented song all answer at once. */
async function expectAppFast(songId: number) {
  for (const path of PAGE_READS) {
    const started = performance.now()
    const res = await api.get(path)
    const took = performance.now() - started
    expect(res.ok(), path).toBe(true)
    expect(took, `${path} took ${Math.round(took)} ms`).toBeLessThan(FAST_MS)
  }
  const started = performance.now()
  const shown = await api.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(shown.ok()).toBe(true)
  expect((await api.post('/api/presentation/stop')).ok()).toBe(true)
  expect(performance.now() - started).toBeLessThan(FAST_MS)
}

/** Saves a song on the computer (a new one without `id`); returns its id. */
async function saveSong(song: { id?: number; title: string }) {
  const res = await api.post('/api/songs', {
    data: {
      id: song.id,
      title: song.title,
      slides: [{ content: `<p>${song.title}</p>`, sortOrder: 0 }],
    },
  })
  expect(res.ok()).toBe(true)
  return (await res.json()).data.id as number
}

async function songTotal(): Promise<number> {
  const res = await api.get('/api/songs?limit=1&offset=0')
  return (await res.json()).data.total
}

/** Waits for the sync service to be taken as down, a change kept here. */
async function expectNotSynced() {
  await expect
    .poll(async () => (await backendStatus()).sync.unreachableSince, {
      timeout: 120_000,
      intervals: [1000],
    })
    .not.toBeNull()
  expect((await backendStatus()).sync.pendingCount).toBeGreaterThan(0)
}

/** Waits for the backend to be back and every kept change to be out. */
async function expectSyncedAgain() {
  await expect
    .poll(
      async () => {
        const { sync } = await backendStatus()
        return sync.unreachableSince === null && sync.pendingCount === 0
      },
      { timeout: 180_000, intervals: [2000] },
    )
    .toBe(true)
}

/** The desktop app's page, signed in as the super admin. */
async function openDesktop(path = '/songs'): Promise<Page> {
  const page = await desktop.newPage()
  await page.goto(path)
  return page
}

async function signInDesktop(browser: Browser) {
  desktop = await browser.newContext({
    baseURL: server.baseURL,
    storageState: { cookies: [], origins: [] },
  })
  const users = (await (
    await desktop.request.get('/api/auth/local-users')
  ).json()) as { data: { id: number; isSuperAdmin: boolean }[] }
  const admin = users.data.find((user) => user.isSuperAdmin)
  await desktop.request.post('/api/auth/login', {
    data: { userId: admin?.id },
  })
}

/** A user with a phone, deleted after `use`. */
async function withPhoneUser(
  use: (user: { name: string; token: string }) => Promise<void>,
) {
  const name = `Phone ${Date.now()}`
  const created = await api.post('/api/users', {
    data: { name, permissions: ['songs.view', 'control_room.view'] },
  })
  const { data } = await created.json()
  try {
    await use({ name, token: data.token as string })
  } finally {
    await api.delete(`/api/users/${data.user.id}`)
  }
}

/**
 * The account a phone's requests reach the computer as, at `computer`
 * (through the tunnel when one is open, which signs them in itself).
 */
async function expectPhoneAs(
  app: Page,
  computer: string,
  { name, token }: { name: string; token: string },
) {
  const me = () =>
    app
      .evaluate(
        async ({ address, token }) => {
          const res = await fetch(`${address}/api/auth/me`, {
            headers: { 'X-User-Auth': token },
          })
          return ((await res.json()) as { data: { name: string } | null }).data
            ?.name
        },
        { address: computer, token },
      )
      .catch(() => null)
  await expect.poll(me, { timeout: 60_000 }).toBe(name)
}

async function restartServer() {
  await server.stop()
  await server.start(serverEnv)
  await api.dispose()
  api = await server.adminRequest()
}

/** How long the server took from start to ready, as it printed it. */
function bootMs(): number {
  return Number(server.log.match(/Server Ready \(total: ([\d.]+)ms\)/)?.[1])
}

test.describe
  .serial('The backend down never interrupts the church', () => {
    test.setTimeout(420_000)
    let songId = 0
    let songsBefore = 0

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(420_000)
      await s3.start()
      await service.start(s3.endpoint, {
        SYNC_COMPACT_AFTER: '100000',
        // The phone app's pages come from this computer.
        ALLOWED_ORIGINS: server.baseURL,
      })
      backend = new BackendSwitch(service.url)
      await backend.start()
      const lanPort = await freePort()
      lanUrl = `http://${LAN_HOST}:${lanPort}`
      serverEnv = {
        CHURCH_HUB_BACKEND_URL: backend.url,
        CHURCH_HUB_SYNC_URL: backend.url,
        CHURCH_HUB_SIGNALING_URL: backend.url,
        CHURCH_HUB_TEST_LAN_PORT: String(lanPort),
        CHURCH_HUB_SONG_UPDATES_AT_START: 'false',
        CHURCH_HUB_BACKUP_PUBLIC_SOURCES: '',
      }
      await server.start(serverEnv)
      api = await server.adminRequest()
      await signInDesktop(browser)

      const connected = await api.post('/api/sync/cloud', {
        data: { serviceUrl: backend.url },
      })
      expect(connected.status()).toBe(200)
      const remote = await api.put('/api/remote-access', {
        data: { enabled: true },
      })
      room = (await remote.json()).data
      songId = await saveSong({ title: `Backend down ${Date.now()}` })
      // The whole library goes up once; then the cloud is in step.
      await expect
        .poll(
          async () => {
            await api.post('/api/sync/now')
            return (await backendStatus()).sync.pendingCount
          },
          { timeout: 180_000, intervals: [1000, 2000] },
        )
        .toBe(0)
      songsBefore = await songTotal()
    })

    test.afterAll(async () => {
      await desktop?.close()
      await api?.dispose()
      await server.dispose()
      await backend?.stop()
      await service.dispose()
      await s3.stop()
    })

    test('(a) down from the start: the app starts and answers at once, says only that changes are not synced, and phones on the church Wi-Fi come in; back, the kept change goes out once', async ({
      browser,
    }) => {
      await backend.set('down')
      await restartServer()
      if (checksTimingBudgets) expect(bootMs()).toBeLessThan(30_000)
      await expectAppFast(songId)

      await saveSong({ id: songId, title: `Edited while down ${Date.now()}` })
      await expectNotSynced()
      await expectAppFast(songId)

      // One quiet row, no dialog; its details say what waits.
      const page = await openDesktop()
      const row = page.getByTestId('backend-status-indicator')
      await expect(row).toBeVisible()
      await expect(row).toContainText(/Changes not synced|nesincronizate/)
      await row.click()
      const details = page.getByTestId('backend-status-details')
      await expect(details.getByTestId('backend-status-pending')).toContainText(
        /[1-9]/,
      )
      await expect(page.getByRole('alertdialog')).toHaveCount(0)
      await page.close()

      // Feedback can't leave: the app says so, and keeps what was typed.
      const feedback = await api.post('/api/feedback', {
        data: { message: 'e2e feedback' },
      })
      expect(feedback.status()).toBe(503)
      expect((await feedback.json()).error).toBe('service_unreachable')

      // The relay is down too: phones on the church Wi-Fi come in directly.
      await expect
        .poll(async () => (await backendStatus()).relay.unreachableSince)
        .not.toBeNull()
      await withPhoneUser(async ({ name, token }) => {
        const started = Date.now()
        const { phone, app } = await openPairedPhone(
          browser,
          {
            token,
            pairing: { relay: backend.url, room: room.secret },
            computer: lanUrl,
          },
          lanUrl,
        )
        await expectPhoneAs(app, lanUrl, { name, token })
        // The app itself is in, not its "Connect to Server" page.
        await expect(
          app.getByRole('heading', { name: /Connect to server/ }),
        ).toHaveCount(0)
        await expect(app.locator('nav').first()).toBeVisible()
        expect(Date.now() - started).toBeLessThan(15_000)
        await phone.close()
      })
      await test.step('the backend back: the kept change goes out once, the row clears by itself', async () => {
        const page = await openDesktop()
        await expect(page.getByTestId('backend-status-indicator')).toBeVisible()
        await backend.set('up')
        await expectSyncedAgain()
        await expect(page.getByTestId('backend-status-indicator')).toHaveCount(
          0,
          { timeout: 30_000 },
        )
        await page.close()
        // Nothing doubled here by the merge.
        expect(await songTotal()).toBe(songsBefore)
      })
    })

    test('(b) down in the middle of a service, (d) failing with 5xx, (c) hanging: the app goes on, nothing waits on it', async () => {
      const page = await openDesktop()
      await backend.set('down')
      await saveSong({ id: songId, title: `Edited mid-service ${Date.now()}` })
      await expectNotSynced()
      await expectAppFast(songId)
      await expect(page.getByTestId('backend-status-indicator')).toBeVisible()

      await backend.set('error')
      await saveSong({ id: songId, title: `Edited on 5xx ${Date.now()}` })
      await expectAppFast(songId)
      expect((await backendStatus()).sync.unreachableSince).not.toBeNull()

      await backend.set('hang')
      await saveSong({
        id: songId,
        title: `Edited while hanging ${Date.now()}`,
      })
      // A sync cycle now hangs on the backend: the app doesn't.
      await expectAppFast(songId)
      // Turning remote access off and on doesn't wait on the relay either.
      for (const enabled of [false, true]) {
        const started = performance.now()
        const res = await api.put('/api/remote-access', { data: { enabled } })
        expect(res.ok()).toBe(true)
        expect(performance.now() - started).toBeLessThan(5000)
      }
      // A sign-in that needs the backend says so next to its button.
      const check = await api.get('/api/backend/check?part=sync')
      expect((await check.json()).data.answers).toBe(false)
      const youtube = await openDesktop('/settings/livestream/youtube')
      await youtube.getByRole('button', { name: /YouTube/ }).click()
      await expect(youtube.getByTestId('service-unreachable')).toBeVisible()
      await youtube.close()

      // Back (the hanging requests dropped): every kept change goes out.
      await backend.set('down')
      await backend.set('up')
      await expectSyncedAgain()
      await expect(page.getByTestId('backend-status-indicator')).toHaveCount(
        0,
        { timeout: 30_000 },
      )
      await page.close()
    })

    test('the relay back after a restart that forgot the room: a phone away from the church connects over WebRTC', async ({
      browser,
    }) => {
      // The backend restarts: its rooms live in memory and are gone.
      await service.dispose()
      await service.start(s3.endpoint, {
        SYNC_COMPACT_AFTER: '100000',
        ALLOWED_ORIGINS: server.baseURL,
      })
      // The computer finds its room gone and opens it again within 30 s.
      const roomOpen = async () =>
        (
          (await (
            await fetch(`${backend.url}/signal/${room.secret}/check`)
          ).json()) as { active: boolean }
        ).active
      await expect.poll(roomOpen, { timeout: 90_000 }).toBe(true)
      // And says so at once, though the relay now holds its next request for
      // 25 s: until then the pairing code would stay the church network's.
      await expect
        .poll(async () => (await backendStatus()).relay.unreachableSince, {
          timeout: 10_000,
        })
        .toBeNull()
      await withPhoneUser(async ({ name, token }) => {
        const { phone, app } = await openPairedPhone(
          browser,
          {
            token,
            pairing: { relay: backend.url, room: room.secret },
            computer: UNREACHABLE_COMPUTER,
          },
          server.baseURL,
        )
        await expectPhoneAs(app, UNREACHABLE_COMPUTER, { name, token })
        await phone.close()
      })
      expect((await backendStatus()).relay.unreachableSince).toBeNull()
    })
  })
