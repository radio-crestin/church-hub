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
 * The music playing on the church computer shows at the bottom of every page
 * but Music (which shows the same player in full): its title, which opens
 * Music, and its controls. A computer keeps it on pause too, with a button
 * that closes it until the music plays again; a phone shows it only while
 * the music plays, on top of the live controls and the tab bar. The bar
 * stands below the page, never over it. Stopped, it is gone.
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

test.describe('The music bar on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('shows on pause too, closes until the music plays again, and goes when it stops', async ({
    page,
    context,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/music')
    const clear = page.getByTestId('music-clear-queue')
    await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
    if (await clear.isVisible()) await clear.click()
    await trackRow(page).click()
    await expect(trackRow(page)).toHaveAttribute('data-current', 'true')

    // Music shows the player in full: no bar there.
    const bar = page.getByTestId('music-bar')
    await expect(bar).toHaveCount(0)

    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)
    await expect(bar).toBeVisible()
    await expect(bar).toHaveAttribute('data-state', 'playing')
    await expect(
      page.getByRole('region', { name: 'Now playing' }),
    ).toBeVisible()
    await expect(bar.getByTestId('music-bar-track-title')).toHaveText(AMAZING)
    await expect(bar.getByTestId('music-bar-track')).toHaveAccessibleName(
      `${AMAZING}, open in Music`,
    )
    await expect(bar.getByTestId('music-progress')).toBeVisible()
    await expectBelowThePage(page, bar)
    expect((await box(bar)).bottom).toBeLessThanOrEqual(900.5)

    // Paused, it stays; the keyboard reaches its buttons.
    await bar.getByTestId('music-bar-track').focus()
    await page.keyboard.press('Tab')
    const playPause = bar.getByTestId('music-play-pause')
    await expect(playPause).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(bar).toHaveAttribute('data-state', 'paused')
    await expect(playPause).toHaveAccessibleName('Play')

    // Closed, it stays closed from page to page.
    await bar.getByRole('button', { name: 'Close the music player' }).click()
    await expect(bar).toHaveCount(0)
    await page.getByTestId('sidebar-link-bible').click()
    await expect(page).toHaveURL(/\/bible/)
    await expect(bar).toHaveCount(0)

    // The music plays again (here from another device): the bar is back.
    const otherDevice = await context.newPage()
    await setAppLanguage(otherDevice, 'en')
    await otherDevice.goto('/music')
    const toggle = trackRow(otherDevice).getByTestId('music-current-toggle')
    await expect(toggle).toHaveAttribute('data-state', 'paused', {
      timeout: 20_000,
    })
    await trackRow(otherDevice).hover()
    await toggle.click()
    await expect(bar).toBeVisible()
    await expect(bar).toHaveAttribute('data-state', 'playing')

    // Its title opens Music.
    await bar.getByTestId('music-bar-track').click()
    await expect(page).toHaveURL(/\/music$/)
    await expect(bar).toHaveCount(0)

    // Stopped (the queue cleared on the other device): gone.
    await page.getByTestId('sidebar-link-songs').click()
    await expect(bar).toBeVisible()
    await otherDevice.getByTestId('music-clear-queue').click()
    await expect(bar).toHaveCount(0)
    await otherDevice.close()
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
    await expect(bar.getByTestId('music-bar-close')).toHaveCount(0)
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
    await expect(bar).toHaveAttribute('data-state', 'playing')
    await bar.getByTestId('music-play-pause').tap()
    await expect(bar).toHaveCount(0)
    await page.goto('/music')
    await expect(
      trackRow(page).getByTestId('music-current-toggle'),
    ).toHaveAttribute('data-state', 'paused')
  })
})
