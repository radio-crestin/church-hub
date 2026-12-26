import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { cookieOf } from './helpers/heavy-work/cookie-of'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { rawRequest } from './helpers/raw-request'
import { sendAndLeave } from './helpers/send-and-leave'
import { signedInUser } from './helpers/signed-in-user'
import { SyncService } from './helpers/sync-service'
import { renderWrittenNotes } from '../src/features/release-notes/service/writtenNotesBlock'

/**
 * The first start after an update offers the cloud backups (CH-387) to an
 * administrator on the church computer who doesn't have them: never on a
 * new install, never over a presentation, a stream or a recording; "Not
 * now" lasts until the next update, and the one button signs in with
 * Google and turns the daily backups on. It has a window of its own, and
 * what's new in the version (whats-new.spec.ts) opens only after it. The
 * server says which version it is through APP_VERSION, as the desktop
 * shell tells it.
 */

const OWNER = { sub: 'google-update-1', email: 'update.owner@example.com' }
const SOON = { timeout: 15_000 }
/** What's new in every version here. */
const notes = (title: string) => ({
  highlights: [{ title, text: '…' }],
  features: [],
  bugFixes: [],
})
const NOTES = renderWrittenNotes({
  en: notes('Songs by number'),
  ro: notes('Cântări după număr'),
}).join('\n')

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const server = new ExtraServer(600)
let obs: MockObs
let api: APIRequestContext

/** The church computer starts Church Hub, at this version. */
async function startVersion(version: string) {
  await api?.dispose()
  await server.stop()
  await server.start({
    APP_VERSION: version,
    CHURCH_HUB_BACKEND_URL: service.url,
    CHURCH_HUB_SYNC_URL: service.url,
  })
  api = await server.adminRequest({ showsUpdate: true })
}

const afterUpdate = async () =>
  (await (await api.get('/api/after-update')).json()).data

async function openApp(
  browser: Browser,
  language: 'en' | 'ro' = 'en',
  viewport = { width: 1280, height: 800 },
) {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
    viewport,
  })
  const page = await context.newPage()
  await page.route('https://api.github.com/**', (route) => {
    const tag = route
      .request()
      .url()
      .match(/\/tags\/(.+)$/)?.[1]
    const published_at = '2026-12-26T10:00:00Z'
    return route.fulfill({
      json: tag ? { tag_name: tag, body: NOTES, published_at } : [],
    })
  })
  await setAppLanguage(page, language)
  await page.goto('/settings/about')
  await expect(page.locator('main').first()).toBeVisible(SOON)
  return page
}

const message = (page: Page) => page.getByTestId('cloud-backup-offer')
const whatsNew = (page: Page) => page.getByTestId('whats-new')

/** Neither window is open. */
async function expectNothing(page: Page) {
  await expect(message(page)).toHaveCount(0, SOON)
  await expect(whatsNew(page)).toHaveCount(0)
}

/** The app asked and had its answer: what isn't shown now won't come by itself. */
async function expectNothingAtStart(page: Page) {
  await page.reload()
  await page.waitForResponse((r) => r.url().endsWith('/api/after-update'))
  await expect(page.locator('main').first()).toBeVisible(SOON)
  await page.waitForLoadState('networkidle')
  await expectNothing(page)
}

/** What was on air is over: not a word until the next start, then the sign-in alone. */
async function expectMessageAtNextStart(page: Page) {
  await expect.poll(async () => (await afterUpdate()).onAir, SOON).toBe(false)
  await page.waitForResponse((r) => r.url().endsWith('/api/after-update'))
  await expectNothing(page)
  await page.reload()
  await expect(message(page)).toBeVisible(SOON)
  await expect(whatsNew(page)).toHaveCount(0)
}

/** The same update once more, with nothing said about it yet. */
async function forgetClosed() {
  const { update } = await afterUpdate()
  writeFileSync(
    join(server.dataDir, 'after-update.json'),
    JSON.stringify({ ...update, closed: [] }),
  )
}

/**
 * Presses `button` of a notice and leaves in the same moment: whatever the
 * page would send after the press itself is lost, as when it is gone by
 * then. The page that opens next must find it closed, round after round.
 */
async function expectHeldAsPageGoes(
  page: Page,
  { button, closes }: { button: Locator; closes: string[] },
) {
  for (let round = 0; round < 5; round++) {
    await forgetClosed()
    await page.reload()
    await expect(button).toBeVisible(SOON)
    const loaded = page.waitForEvent('load')
    await button.evaluate((element: HTMLElement) => {
      element.click()
      Object.assign(window, { fetch: () => new Promise(() => {}) })
      location.reload()
    })
    await loaded
    await expect
      .poll(async () => (await afterUpdate()).update.closed.sort())
      .toEqual(closes)
    await page.waitForLoadState('networkidle')
    await expect(button).toHaveCount(0)
  }
}

async function present() {
  const song = await api.post('/api/songs', {
    data: {
      title: `E2E Update ${Date.now()}`,
      slides: [{ content: '<p>Aleluia</p>', sortOrder: 0 }],
    },
  })
  const { id } = (await song.json()).data
  const live = await api.post('/api/presentation/temporary-song', {
    data: { songId: id },
  })
  expect(live.ok()).toBe(true)
}

test.describe
  .serial('The first start after an update', () => {
    test.setTimeout(180_000)

    test.beforeAll(async () => {
      await s3.start()
      await google.start()
      google.account = OWNER
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        BACKUP_SECRET: 'e2e-update-backup-secret',
        BACKUP_KEY_SECRET: 'e2e-update-backup-key-secret',
        BACKUP_S3_ENDPOINT: s3.endpoint,
        BACKUP_S3_BUCKET: 'church-hub-backups',
        BACKUP_S3_REGION: 'us-east-1',
        BACKUP_S3_ACCESS_KEY_ID: 'e2e-backup-access-key',
        BACKUP_S3_SECRET_ACCESS_KEY: 'e2e-backup-secret-key',
      })
      obs = await startMockObs()
      await startVersion('9.0.0')
    })

    test.afterAll(async () => {
      await api?.dispose()
      await server.dispose()
      await obs?.close()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('a new install has no update to speak of', async ({ browser }) => {
      expect(await afterUpdate()).toEqual({ update: null, onAir: false })
      const page = await openApp(browser)
      await expectNothingAtStart(page)
      await page.context().close()
    })

    test('after an update it waits for a start with nothing on air, and goes when something starts', async ({
      browser,
    }) => {
      await api.put('/api/livestream/obs/config', {
        data: { host: '127.0.0.1', port: obs.port, password: '' },
      })
      await startVersion('9.1.0')
      expect((await afterUpdate()).update).toMatchObject({
        fromVersion: '9.0.0',
        toVersion: '9.1.0',
      })
      await present()
      const page = await openApp(browser)
      await test.step('over a presentation: nothing', async () => {
        await expectNothingAtStart(page)
        await api.post('/api/presentation/stop')
        await expectMessageAtNextStart(page)
        await present()
        await expectNothing(page)
        await api.post('/api/presentation/stop')
        await expectMessageAtNextStart(page)
      })
      await test.step('over a recording or a live stream: nothing', async () => {
        const connected = await api.post('/api/livestream/obs/connect')
        expect(connected.ok()).toBe(true)
        obs.setRecording(true)
        await expectNothing(page)
        await expectNothingAtStart(page)
        obs.setRecording(false)
        await expectMessageAtNextStart(page)
        obs.setStreaming(true)
        await expectNothing(page)
        obs.setStreaming(false)
        await expectMessageAtNextStart(page)
      })
      await page.context().close()
    })

    test('only an administrator on the church computer is told', async ({
      browser,
    }) => {
      const token = await signedInUser(api, server.baseURL, [
        'control_room.view',
        'songs.view',
        'settings.view',
      ])
      for (const method of ['GET', 'DELETE']) {
        const path =
          method === 'GET'
            ? '/api/after-update'
            : '/api/after-update/cloud-backup'
        const refused = await rawRequest(server.baseURL, path, {
          method,
          headers: { Cookie: `user_auth=${token}` },
        })
        expect(refused.status).toBe(403)
      }
      // Someone else's window on this computer, and a page popped out of it.
      const page = await openApp(browser)
      await expect(message(page)).toBeVisible(SOON)
      await page.goto('/settings/about?standalone=true')
      await page.waitForLoadState('networkidle')
      await expectNothing(page)
      await page.context().clearCookies()
      await page
        .context()
        .addCookies([{ name: 'user_auth', value: token, url: server.baseURL }])
      await page.goto('/songs')
      await page.waitForLoadState('networkidle')
      await expectNothing(page)
      await page.context().close()
    })

    test('"Not now" goes on to what is new, until the next update brings both back, in Romanian and on a narrow window too', async ({
      browser,
    }) => {
      const page = await openApp(browser)
      await expect(message(page)).toBeVisible(SOON)
      await expect(whatsNew(page)).toHaveCount(0)
      // A stray press beside it is no answer.
      await page.mouse.click(5, 5)
      await message(page).getByRole('button', { name: 'Not now' }).click()
      await expect(message(page)).toHaveCount(0)
      await test.step('then what is new, alone', async () => {
        await expect(whatsNew(page)).toContainText('Songs by number')
        await expect(whatsNew(page).getByText('Google')).toHaveCount(0)
        await page.reload()
        await expect(whatsNew(page)).toBeVisible(SOON)
        await expect(message(page)).toHaveCount(0)
        await whatsNew(page).getByRole('button', { name: 'Got it' }).click()
        await expectNothingAtStart(page)
      })
      await page.context().close()

      await startVersion('9.1.0')
      const again = await openApp(browser)
      await expectNothingAtStart(again)
      await again.context().close()

      await startVersion('9.2.0')
      const phone = await openApp(browser, 'ro', { width: 390, height: 844 })
      await expect(message(phone)).toBeVisible(SOON)
      await expect(message(phone)).toContainText('Păstrează datele bisericii')
      const box = await message(phone).boundingBox()
      expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true)
      await phone.keyboard.press('Escape')
      await expect(message(phone)).toHaveCount(0)
      await expect(whatsNew(phone)).toContainText('Cântări după număr')
      await phone.context().close()
    })

    test('"Not now" holds however soon the page goes after it', async ({
      browser,
    }) => {
      const page = await openApp(browser)
      await expectHeldAsPageGoes(page, {
        button: message(page).getByRole('button', { name: 'Not now' }),
        closes: ['cloud-backup'],
      })
      await page.context().close()
    })

    test('its button signs in with Google, turns the daily backups on and goes on to what is new; whoever has them is never told again', async ({
      browser,
    }) => {
      await startVersion('9.3.0')
      const page = await openApp(browser)
      const popup = page.waitForEvent('popup')
      await message(page)
        .getByRole('button', { name: 'Continue with Google' })
        .click()
      await expect((await popup).locator('body')).toContainText(
        'Signed in to Church Hub Cloud',
        { timeout: 30_000 },
      )
      await expect(message(page)).toHaveCount(0, SOON)
      await expect(page.getByText('Cloud backups are on')).toBeVisible()
      await expect(whatsNew(page)).toBeVisible()
      const status = (await (await api.get('/api/backup/cloud/status')).json())
        .data
      expect(status).toMatchObject({
        signedIn: true,
        email: OWNER.email,
        autoBackupEnabled: true,
      })
      await page.context().close()

      await startVersion('9.4.0')
      expect((await afterUpdate()).update).toMatchObject({ closed: [] })
      const later = await openApp(browser)
      await expect(whatsNew(later)).toBeVisible(SOON)
      await expect(message(later)).toHaveCount(0)
      await later.context().close()
      // Nor does an invitation ask to sign in, after the restart (CH-386).
      const connection = await api.get('/api/sync/cloud/connection')
      expect((await connection.json()).data).toEqual({
        connected: false,
        signedIn: true,
        canConnect: true,
      })
    })

    test('"Got it" holds however soon the page goes after it', async ({
      browser,
    }) => {
      const page = await openApp(browser)
      await expectHeldAsPageGoes(page, {
        button: whatsNew(page).getByRole('button', { name: 'Got it' }),
        closes: ['cloud-backup', 'whats-new'],
      })
      await page.context().close()
    })

    test('a notice closed as its page goes stays closed, however busy the server is', async () => {
      await startVersion('9.5.0')
      expect((await afterUpdate()).update).toMatchObject({ closed: [] })
      const headers = { Cookie: await cookieOf(api) }
      // As a page does that opens: dozens of questions at once, then this.
      const send = (method: string, path: string) =>
        sendAndLeave(server.baseURL, method, path, headers)
      await Promise.all([
        ...Array.from({ length: 60 }, () => send('GET', '/api/songs')),
        send('DELETE', '/api/after-update/whats-new'),
      ])
      await expect
        .poll(async () => (await afterUpdate()).update.closed)
        .toEqual(['whats-new'])
    })
  })
