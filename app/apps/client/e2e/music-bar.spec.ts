import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * The music playing on the church computer: its title, which opens Music,
 * and its controls. A computer has it only in the sidebar, playing or paused
 * (sidebar-music.spec.ts): never in a page header, never at the bottom. A
 * phone has it at the bottom of every page but Music (which shows the
 * player in full), only while the music plays, on top of the live controls
 * and the tab bar, below the page, never over it. Stopped, it is gone.
 */

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
test.afterEach(({ page }) => stopMusic(page))

const AMAZING = 'Amazing Grace'

const trackRow = (page: Page) =>
  page.getByTestId('music-track-row').filter({ hasText: AMAZING })

async function playAmazingGrace(page: Page) {
  await page.goto('/music')
  await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
  await trackRow(page).click()
  await expect(trackRow(page)).toHaveAttribute('data-current', 'true')
}

async function box(locator: Locator) {
  const found = await locator.boundingBox()
  if (!found) throw new Error('not on the page')
  return { top: found.y, bottom: found.y + found.height }
}

/** The page's scrolling area ends where the bar starts. */
async function expectBelowThePage(page: Page, bar: Locator) {
  const area = await box(page.locator('[data-page-scroll]'))
  expect(area.bottom).toBeLessThanOrEqual((await box(bar)).top + 0.5)
}

test.describe('The music playing on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('shows only in the sidebar, never in a page header nor at the bottom, playing or paused', async ({
    page,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/music')
    const clear = page.getByTestId('music-clear-queue')
    await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
    if (await clear.isVisible()) await clear.click()
    await trackRow(page).click()
    await expect(trackRow(page)).toHaveAttribute('data-current', 'true')

    const section = page.getByTestId('sidebar-music-section')
    const nowPlaying = page.getByTestId('sidebar-music')

    // Page after page: the sidebar has it, the page header and the bottom don't.
    for (const pageId of [
      'songs',
      'bible',
      'schedules',
      'gallery',
      'present',
    ]) {
      await page.getByTestId(`sidebar-link-${pageId}`).click()
      await expect(page).toHaveURL(new RegExp(`/${pageId}`))
      await expect(page.getByTestId('page-header').first()).toBeVisible()
      await expect(
        page.getByTestId('page-header').getByRole('group', {
          name: 'Now playing',
        }),
      ).toHaveCount(0)
      await expect(page.getByTestId('music-bar')).toHaveCount(0)
      await expect(section).toBeVisible()
    }
    await page.getByTestId('sidebar-link-songs').click()
    await expect(nowPlaying).toHaveAttribute('data-state', 'playing')
    await expect(page.getByRole('group', { name: 'Now playing' })).toHaveCount(
      1,
    )
    await expect(
      nowPlaying.getByTestId('sidebar-music-track-title'),
    ).toHaveText(AMAZING)
    await expect(
      nowPlaying.getByTestId('sidebar-music-track'),
    ).toHaveAccessibleName(`${AMAZING}, open in Music`)

    // Paused, it stays; the keyboard reaches its buttons.
    await nowPlaying.getByTestId('sidebar-music-track').focus()
    await page.keyboard.press('Tab')
    const toggle = nowPlaying.getByTestId('sidebar-music-play-pause')
    await expect(toggle).toBeFocused()
    await expect(toggle).toHaveAccessibleName(`Pause ${AMAZING}`)
    await page.keyboard.press('Enter')
    await expect(nowPlaying).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName(`Play ${AMAZING}`)
    await expect(page.getByTestId('music-bar')).toHaveCount(0)

    // Its title opens Music.
    await nowPlaying.getByTestId('sidebar-music-track').click()
    await expect(page).toHaveURL(/\/music$/)

    // Stopped: gone from the sidebar too.
    await page.getByTestId('sidebar-music-stop').click()
    await expect(section).toHaveCount(0)
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await expect(page.getByTestId('page-header')).toBeVisible()
    await expect(page.getByRole('group', { name: 'Now playing' })).toHaveCount(
      0,
    )
  })
})

async function makeSongLive(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Music bar song ${Date.now()}`,
      slides: [
        { content: '<p>Strofa unu</p>', sortOrder: 0 },
        { content: '<p>Strofa doi</p>', sortOrder: 1 },
      ],
    },
  })
  expect(response.status()).toBe(201)
  const songId = ((await response.json()).data as { id: number }).id
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  return songId
}

test.describe('The music bar on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  let songId: number | undefined
  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    if (songId) await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  test('shows only while the music plays, on top of the live controls and the tab bar', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    songId = await makeSongLive(request)
    await playAmazingGrace(page)
    const bar = page.getByTestId('music-bar')
    await expect(bar).toHaveCount(0)

    // On the songs list: the bar, then what is live, then the tab bar.
    await page.getByTestId('mobile-tab-songs').tap()
    await expect(bar).toBeVisible()
    await expect(bar.getByTestId('music-bar-track-title')).toHaveText(AMAZING)
    await expect(bar.getByTestId('music-bar-progress')).toBeAttached()
    await expect(
      page
        .getByTestId('page-header')
        .getByRole('group', { name: 'Now playing' }),
    ).toHaveCount(0)
    const strip = page.getByTestId('mobile-live-strip')
    const tabBar = page.getByTestId('mobile-tab-bar')
    await expect(strip).toBeVisible()
    expect((await box(bar)).bottom).toBeLessThanOrEqual(
      (await box(strip)).top + 0.5,
    )
    expect((await box(strip)).bottom).toBeLessThanOrEqual(
      (await box(tabBar)).top + 0.5,
    )
    await expectBelowThePage(page, bar)
    const barHeight = (await box(bar)).bottom - (await box(bar)).top
    expect(barHeight).toBeGreaterThanOrEqual(48)
    expect(barHeight).toBeLessThanOrEqual(57)

    // On a song: the bar on top of the song's own controls.
    await page.goto(`/songs/${songId}`)
    const controls = page.getByTestId('song-phone-controls')
    await expect(controls).toBeVisible({ timeout: 15_000 })
    await expect(bar).toBeVisible()
    expect((await box(bar)).bottom).toBeLessThanOrEqual(
      (await box(controls)).top + 0.5,
    )
    expect((await box(controls)).bottom).toBeLessThanOrEqual(
      (await box(tabBar)).top + 0.5,
    )
    await expectBelowThePage(page, bar)
    // The slides fit the room left above the bar, never running under it.
    expect(
      (await box(page.getByTestId('song-phone-slides'))).bottom,
    ).toBeLessThanOrEqual((await box(bar)).top + 0.5)

    // Its title opens Music.
    await bar.getByTestId('music-bar-track').tap()
    await expect(page).toHaveURL(/\/music$/)
    await expect(bar).toHaveCount(0)

    // Paused from the bar, it goes: a phone shows it only while music plays.
    await page.getByTestId('mobile-tab-songs').tap()
    await expect(bar).toBeVisible()
    await bar.getByTestId('music-play-pause').tap()
    await expect(bar).toHaveCount(0)
    await page.goto('/music')
    await expect(
      trackRow(page).getByTestId('music-current-toggle'),
    ).toHaveAttribute('data-state', 'paused')
  })
})
