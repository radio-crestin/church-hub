import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { FakeGoogle } from './helpers/fake-google'
import { FakeS3 } from './helpers/fake-s3'
import { PublicAppServer } from './helpers/public-app'
import { mintOwnerTicket, SyncService } from './helpers/sync-service'
import {
  findSchedule,
  findSong,
  pageApi,
  waitForApp,
  waitForLibrary,
} from './helpers/web-app'
import { churchMenuName, signInOnWeb } from './helpers/web-sign-in'

/**
 * A link to a song or a presentation names it by the church's uuid, the
 * same on every device: each database numbers its own rows, so `/songs/1`
 * on one browser is another song (or none) on the next. Copied on browser
 * A, the link opens the same item on browser B; an old numeric address
 * still opens the item on the browser that made it; a uuid this browser
 * doesn't have says so, kindly, once its library is in.
 */

const RUN = Date.now()
const MEMBER = { sub: 'google-uuid-member', email: 'uuid.member@example.com' }
const CHURCH = `E2E Links Church ${RUN}`
const SONG = `E2E Linked Song ${RUN}`
const PROGRAM = `E2E Linked Program ${RUN}`
const UUID_PATH = '[0-9a-f-]{32,36}'

const s3 = new FakeS3()
const google = new FakeGoogle()
const service = new SyncService()
const publicApp = new PublicAppServer()
let slug = ''

async function signedInBrowser(browser: Browser) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 860 },
    locale: 'en-US',
  })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const page = await context.newPage()
  google.account = MEMBER
  await signInOnWeb(page, publicApp.url)
  await expect(churchMenuName(page)).toHaveText(CHURCH, { timeout: 150_000 })
  await waitForLibrary(page)
  await pageApi(page, 'POST', '/api/settings/app_settings', {
    key: 'language',
    value: 'en',
  })
  return { context, page }
}

/** Sends this browser's changes to the church, until none are left. */
async function sendChanges(page: Page) {
  await expect
    .poll(
      async () => {
        await pageApi(page, 'POST', '/api/sync/now')
        const status = await pageApi(page, 'GET', '/api/sync/status')
        return (status.json?.data as { pendingCount: number } | undefined)
          ?.pendingCount
      },
      { timeout: 60_000, intervals: [1000, 2000] },
    )
    .toBe(0)
}

async function copiedLink(page: Page, menu: string) {
  await selectAction(page, menu, 'copy-app-link')
  return page.evaluate(() => navigator.clipboard.readText())
}

const pathOf = (page: Page) => new URL(page.url()).pathname

test.describe
  .serial('Links to songs and presentations open the same item on every device', () => {
    test.setTimeout(400_000)
    let a: { context: BrowserContext; page: Page }
    let b: { context: BrowserContext; page: Page }
    let songOnA = 0
    let programOnA = 0
    let songLink = ''
    let programLink = ''

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(400_000)
      await s3.start()
      await google.start()
      await service.start(s3.endpoint, {
        ...google.serviceEnv,
        ALLOWED_ORIGINS: publicApp.url,
      })
      await publicApp.start()
      const response = await fetch(`${service.url}/sync/member/churches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${mintOwnerTicket(MEMBER)}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: CHURCH,
          city: 'Oradea',
          country: 'RO',
          userName: 'E2E Elder',
        }),
      })
      expect(response.status).toBe(201)
      slug = ((await response.json()) as { slug: string }).slug

      // Two browsers of the church. B numbers its own song and program
      // first, so A's ids name other rows on B.
      a = await signedInBrowser(browser)
      b = await signedInBrowser(browser)
      for (const [path, body] of [
        ['/api/songs', { title: `B only ${RUN}`, slides: [] }],
        ['/api/schedules', { title: `B only ${RUN}` }],
      ] as const) {
        const made = await pageApi(b.page, 'POST', path, body)
        expect(made.status, JSON.stringify(made.json)).toBe(201)
      }
      const song = await pageApi(a.page, 'POST', '/api/songs', {
        title: SONG,
        slides: [{ content: '<p>Har și pace vouă</p>', sortOrder: 0 }],
      })
      expect(song.status, JSON.stringify(song.json)).toBe(201)
      songOnA = (song.json?.data as { id: number }).id
      const program = await pageApi(a.page, 'POST', '/api/schedules', {
        title: PROGRAM,
      })
      expect(program.status, JSON.stringify(program.json)).toBe(201)
      programOnA = (program.json?.data as { id: number }).id
      await sendChanges(a.page)
      await sendChanges(b.page)
    })

    test.afterAll(async () => {
      await a?.context.close()
      await b?.context.close()
      await publicApp.stop()
      await service.dispose()
      await google.stop()
      await s3.stop()
    })

    test('on A, the song’s address and its copied link name it by uuid', async () => {
      await a.page.goto(`${publicApp.url}/${slug}/songs/${songOnA}`)
      await expect(a.page.getByText('Har și pace vouă').first()).toBeVisible({
        timeout: 60_000,
      })
      // The old numeric address still opens it here; the address becomes the uuid.
      await expect(a.page).toHaveURL(new RegExp(`/${slug}/songs/${UUID_PATH}$`))
      songLink = await copiedLink(a.page, 'song-actions-menu')
      expect(new URL(songLink).pathname).toBe(pathOf(a.page))
    })

    test('on B, the copied song link opens the same song, under another id', async () => {
      await expect
        .poll(
          async () => {
            await pageApi(b.page, 'POST', '/api/sync/now')
            return findSong(b.page, SONG)
          },
          { timeout: 90_000, intervals: [1000, 2000] },
        )
        .toBeTruthy()
      expect(await findSong(b.page, SONG)).not.toBe(songOnA)
      await b.page.goto(songLink)
      await waitForApp(b.page)
      await expect(b.page.getByText('Har și pace vouă').first()).toBeVisible({
        timeout: 60_000,
      })
      expect(pathOf(b.page)).toBe(new URL(songLink).pathname)

      // A's numeric address is another song here: why links carry the uuid.
      await b.page.goto(`${publicApp.url}/${slug}/songs/${songOnA}`)
      await expect(b.page.getByText(`B only ${RUN}`).first()).toBeVisible({
        timeout: 60_000,
      })
    })

    test('a presentation’s copied link opens the same presentation on B', async () => {
      await a.page.goto(`${publicApp.url}/${slug}/schedules/${programOnA}`)
      await expect(a.page.getByText(PROGRAM).first()).toBeVisible({
        timeout: 60_000,
      })
      await expect(a.page).toHaveURL(
        new RegExp(`/${slug}/schedules/${UUID_PATH}$`),
      )
      programLink = await copiedLink(a.page, 'schedule-presenter-actions-menu')
      expect(new URL(programLink).pathname).toBe(pathOf(a.page))

      await expect
        .poll(
          async () => {
            await pageApi(b.page, 'POST', '/api/sync/now')
            return findSchedule(b.page, PROGRAM)
          },
          { timeout: 90_000, intervals: [1000, 2000] },
        )
        .toBeTruthy()
      expect(await findSchedule(b.page, PROGRAM)).not.toBe(programOnA)
      await b.page.goto(programLink)
      await waitForApp(b.page)
      await expect(b.page.getByText(PROGRAM).first()).toBeVisible({
        timeout: 60_000,
      })
      expect(pathOf(b.page)).toBe(new URL(programLink).pathname)
    })

    test('a uuid this browser doesn’t have says so, with the way back', async () => {
      await b.page.goto(`${publicApp.url}/${slug}/songs/${'0'.repeat(32)}`)
      await waitForApp(b.page)
      const missing = b.page.getByTestId('linked-item-missing')
      await expect(missing).toBeVisible({ timeout: 60_000 })
      await expect(missing).toContainText('This song isn’t on this device')
      await missing.getByRole('button', { name: 'Back to songs' }).click()
      await expect(b.page).toHaveURL(new RegExp(`/${slug}/songs(\\?|$)`))
    })
  })
