import {
  type APIRequestContext,
  type Browser,
  type BrowserContextOptions,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import {
  PUBLIC_ACCOUNT,
  WORSHIP_TEAM_ACCOUNT,
} from '../../server/src/service/users/defaultAccounts'
import en from '../src/i18n/locales/en/presentation.json' with { type: 'json' }

/**
 * The worship team follows the service on their own phones and tablets:
 * the live slide in the preview on the song, Bible and program pages and
 * in the control room, and any of the church's screens opened full screen
 * on their device (the stage monitor on a tablet by the stage), which moves
 * on with the projector. They change nothing: no control that presents,
 * hides or edits is there, and a click on a slide sends nothing. Public
 * still sees the songs and the Bible only, with the preview's notice.
 */

const uniq = Date.now()
const FIRST = `Worship first line ${uniq}`
const SECOND = `Worship second line ${uniq}`

const DESKTOP: BrowserContextOptions = {
  viewport: { width: 1440, height: 900 },
}
const PHONE: BrowserContextOptions = { ...devices['Pixel 7'] }

/**
 * Controls that present, hide, move on or edit a song: none is for the
 * worship team (filling a presentation in is: worship-team-programs.spec).
 */
const CONTROLS = [
  'control-room-next',
  'control-room-phone-next',
  'control-room-phone-hide',
  'song-control-next',
  'song-phone-next',
  'song-project-staged',
  'song-mode-toggle',
  'song-set-key-line',
  'song-edit',
  'schedule-preview-next',
  'mobile-live-strip-next',
  'mobile-live-strip-hide',
]

let worshipUserId = 0
let publicUserId = 0
let songId = 0
let programId = 0
let stageScreenId = 0

async function createUser(
  request: APIRequestContext,
  name: string,
  permissions: readonly string[],
) {
  const created = await request.post('/api/users', {
    data: { name, permissions: [...permissions] },
  })
  expect(created.ok(), await created.text()).toBe(true)
  return (await created.json()).data.user.id as number
}

/** A browser signed in as `userId`, in English, as a phone or a computer. */
async function signedIn(
  browser: Browser,
  userId: number,
  profile: BrowserContextOptions,
) {
  const context = await browser.newContext({
    ...profile,
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    locale: 'en-US',
  })
  const login = await context.request.post('/api/auth/login', {
    data: { userId },
  })
  expect(login.ok(), await login.text()).toBe(true)
  return context
}

/** Every request the page sends that would change what the screens show. */
function presentRequests(page: Page): string[] {
  const sent: string[] = []
  page.on('request', (request) => {
    const { pathname } = new URL(request.url())
    if (request.method() !== 'GET' && pathname.startsWith('/api/presentation'))
      sent.push(`${request.method()} ${pathname}`)
  })
  return sent
}

async function expectNoControls(page: Page, where: string) {
  for (const testId of CONTROLS) {
    await expect(page.getByTestId(testId), `${where}: ${testId}`).toHaveCount(0)
  }
}

async function showSlide(request: APIRequestContext, slideIndex: number) {
  const shown = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex },
  })
  expect(shown.ok(), await shown.text()).toBe(true)
}

test.describe('The worship team follows the screens', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 })

  test.beforeAll(async ({ request }) => {
    worshipUserId = await createUser(
      request,
      `E2E Worship team ${uniq}`,
      WORSHIP_TEAM_ACCOUNT.permissions,
    )
    publicUserId = await createUser(
      request,
      `E2E Public ${uniq}`,
      PUBLIC_ACCOUNT.permissions,
    )
    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Worship song ${uniq}`,
        slides: [
          { content: FIRST, sortOrder: 0 },
          { content: SECOND, sortOrder: 1 },
        ],
      },
    })
    expect(song.ok(), await song.text()).toBe(true)
    songId = (await song.json()).data.id
    const program = await request.post('/api/schedules', {
      data: { title: `E2E Worship program ${uniq}` },
    })
    programId = (await program.json()).data.id
    await request.post(`/api/schedules/${programId}/items`, {
      data: { songId },
    })
    const stage = await request.post('/api/screens', {
      data: { name: `E2E Stage ${uniq}`, type: 'stage' },
    })
    stageScreenId = (await stage.json()).data.id
    await showSlide(request, 0)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/screens/${stageScreenId}`).catch(() => {})
    await request.delete(`/api/schedules/${programId}`).catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
    for (const id of [worshipUserId, publicUserId]) {
      await request.delete(`/api/users/${id}`).catch(() => {})
    }
  })

  for (const [name, profile] of [['on a computer', DESKTOP]] as const) {
    test(`${name}, the previews and a full-screen view follow the projector, and nothing presents or edits`, async ({
      browser,
      request,
    }) => {
      await test.step(`${name}, the previews show the live slide and nothing presents or edits`, async () => {
        await showSlide(request, 0)
        const context = await signedIn(browser, worshipUserId, profile)
        const page = await context.newPage()
        const sent = presentRequests(page)

        // A phone's song, Bible and program pages show no preview, the live
        // strip naming what is up (mobile-song-page, mobile-bible and
        // mobile-programs specs).
        const songPage = `/songs/${songId}`
        for (const path of [
          '/present',
          songPage,
          '/bible',
          `/schedules/${programId}`,
        ]) {
          await page.goto(path)
          if (profile === PHONE && path !== '/present') {
            await expect(
              page.getByTestId('mobile-live-strip-content'),
            ).toHaveAccessibleName(`E2E Worship song ${uniq}`, {
              timeout: 15_000,
            })
          } else {
            await expect(
              page.locator('[data-testid="live-preview"]:visible').first(),
              `${path} previews the live slide`,
            ).toContainText(FIRST, { timeout: 15_000 })
          }
          await expectNoControls(page, path)
        }

        // A click on a slide or a verse reads it; it puts nothing on screen.
        await page.goto(`/songs/${songId}`)
        await page.getByTestId('song-slide-1').click()
        await page.getByTestId('song-slide-1').dblclick()
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('Escape')
        await page.goto('/bible')
        await page
          .getByRole('button', { name: 'Ioan', exact: true })
          .first()
          .click()
        await page
          .getByRole('button', { name: '3', exact: true })
          .first()
          .click()
        const verse = page.getByTestId('bible-verse-row').nth(15)
        await verse.click()
        await verse.dblclick()
        await page.keyboard.press('ArrowDown')
        await verse.click({ button: 'right' })
        await expect(page.getByTestId('verse-menu-present')).toHaveCount(0)
        await page.keyboard.press('Escape')
        await page.waitForTimeout(1_000)
        expect(sent).toEqual([])
        await context.close()
      })
      await test.step(`${name}, a screen opens full screen and moves on with the projector`, async () => {
        await showSlide(request, 0)
        const context = await signedIn(browser, worshipUserId, profile)
        const page = await context.newPage()
        const sent = presentRequests(page)
        await page.goto('/present')

        await page.getByTestId('open-screen-menu').click()
        await page.getByTestId(`open-screen-${stageScreenId}`).click()
        await expect(page).toHaveURL(
          new RegExp(`/screen/${stageScreenId}\\?watch=true$`),
        )
        const screen = page.getByTestId('screen-renderer-root')
        await expect(
          screen.getByText(FIRST).filter({ visible: true }),
        ).toHaveCount(1, { timeout: 15_000 })
        if (profile === DESKTOP) {
          await expect
            .poll(() =>
              page.evaluate(() => document.fullscreenElement !== null),
            )
            .toBe(true)
        }

        await showSlide(request, 1)
        await expect(
          screen.getByText(SECOND).filter({ visible: true }),
        ).toHaveCount(1, { timeout: 15_000 })

        // Its keys change nothing; a tap shows the way back.
        await page.keyboard.press('ArrowRight')
        await page.keyboard.press('Escape')
        await screen.click({ position: { x: 200, y: 300 } })
        await page.getByTestId('watch-screen-close').click()
        await expect(page).toHaveURL(/\/present$/)
        expect(sent).toEqual([])
        await context.close()
      })
    })
  }

  test('Public still sees only the songs and the Bible, and why the preview is empty', async ({
    browser,
  }) => {
    const context = await signedIn(browser, publicUserId, DESKTOP)
    const page = await context.newPage()
    await page.goto(`/songs/${songId}`)
    await expect(page.getByTestId('live-preview-message')).toHaveText(
      en.livePreview.noScreenAccess,
    )
    await expect(page.getByTestId('sidebar-link-present')).toHaveCount(0)
    await expect(page.getByTestId('open-screen-menu')).toHaveCount(0)
    await context.close()
  })
})
