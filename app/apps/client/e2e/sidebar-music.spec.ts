import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * The sidebar keeps a row for the music loaded on the church computer,
 * playing or paused, on every page: the track (a link to Music), play or
 * pause, stop and the volume (the player's own, in a popover). Collapsed to
 * icons it keeps play or pause, named after the track, and the volume; on a
 * phone it sits in the menu drawer. It doesn't follow the
 * bottom bar's show and hide: the bar may be closed, or hidden on a phone's
 * pause, and the row stays. Stopped, both are gone.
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
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  await expect(trackRow(page)).toBeVisible({ timeout: 20_000 })
  await trackRow(page).click()
  await expect(trackRow(page)).toHaveAttribute('data-current', 'true')
}

test.describe('The music row in the sidebar on a computer', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('plays, pauses and stops from any page, collapsed too', async ({
    page,
  }) => {
    await playAmazingGrace(page)
    const row = page.getByTestId('sidebar-music')
    const toggle = row.getByTestId('sidebar-music-play-pause')
    await expect(row).toHaveAttribute('data-state', 'playing')
    await expect(row.getByTestId('sidebar-music-track-title')).toHaveText(
      AMAZING,
    )
    await expect(toggle).toHaveAccessibleName(`Pause ${AMAZING}`)

    // Paused from the sidebar, the Music page follows; the row stays.
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName(`Play ${AMAZING}`)
    await expect(
      trackRow(page).getByTestId('music-current-toggle'),
    ).toHaveAttribute('data-state', 'paused')
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'playing')

    await page.getByTestId('sidebar-link-songs').click()
    await expect(page).toHaveURL(/\/songs/)

    // The volume set from the sidebar is the player's: the bar follows.
    await row.getByTestId('sidebar-music-volume').click()
    const volume = page
      .getByTestId('sidebar-music-volume-panel')
      .getByRole('slider', { name: 'Volume' })
    await expect(volume).toBeVisible()
    const startVolume = await volume.inputValue()
    const nextVolume = startVolume === '0.3' ? '0.6' : '0.3'
    await volume.fill(nextVolume)
    await page.getByTestId('sidebar-link-bible').click()
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)
    await page.getByTestId('sidebar-link-songs').click()
    await expect(
      page.getByTestId('music-bar').getByRole('slider', { name: 'Volume' }),
    ).toHaveValue(nextVolume)
    await page.getByTestId('music-bar-close').click()
    await expect(page.getByTestId('music-bar')).toHaveCount(0)
    await expect(row).toBeVisible()
    await row.getByTestId('sidebar-music-volume').click()
    await expect(volume).toHaveValue(nextVolume)
    await volume.fill(startVolume)
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)

    // Collapsed to icons: play or pause, named after the track, and the
    // volume.
    await page.getByTestId('sidebar-collapse-toggle').click()
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-collapsed',
      'true',
    )
    await expect(row.getByTestId('sidebar-music-track')).toBeHidden()
    await expect(row.getByTestId('sidebar-music-stop')).toBeHidden()
    await expect(toggle).toBeVisible()
    await expect(row.getByTestId('sidebar-music-volume')).toBeVisible()
    await toggle.click()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName(`Play ${AMAZING}`)
    await page.getByTestId('sidebar-collapse-toggle').click()

    // Its title opens Music.
    await row.getByTestId('sidebar-music-track').click()
    await expect(page).toHaveURL(/\/music$/)

    // Stopped: the row goes, and so does the bottom bar.
    await row.getByTestId('sidebar-music-stop').click()
    await expect(row).toHaveCount(0)
    await page.getByTestId('sidebar-link-songs').click()
    await expect(page.getByTestId('music-bar')).toHaveCount(0)
  })
})

test.describe('The music row in the sidebar on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('sits in the menu drawer and stays on pause', async ({ page }) => {
    await playAmazingGrace(page)
    await page.getByTestId('mobile-tab-songs').tap()
    const bar = page.getByTestId('music-bar')
    await expect(bar).toBeVisible()

    await page.getByTestId('phone-menu-button').tap()
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-open',
      'true',
    )
    const row = page.getByTestId('sidebar-music')
    await expect(row).toBeInViewport()
    await expect(row.getByTestId('sidebar-music-track-title')).toHaveText(
      AMAZING,
    )
    await expect(row.getByTestId('sidebar-music-stop')).toBeVisible()
    const toggle = row.getByTestId('sidebar-music-play-pause')
    const toggleBox = await toggle.boundingBox()
    expect(toggleBox?.height ?? 0).toBeGreaterThanOrEqual(36)

    // Paused: the bottom bar goes (a phone's rule), the row stays.
    await toggle.tap()
    await expect(row).toHaveAttribute('data-state', 'paused')
    await expect(bar).toHaveCount(0)

    // The volume opens by touch, over the drawer.
    await row.getByTestId('sidebar-music-volume').tap()
    await expect(
      page
        .getByTestId('sidebar-music-volume-panel')
        .getByRole('slider', { name: 'Volume' }),
    ).toBeInViewport()
    await row.getByTestId('sidebar-music-volume').tap()
    await expect(page.getByTestId('sidebar-music-volume-panel')).toHaveCount(0)

    // Its title opens Music, and the drawer closes.
    await row.getByTestId('sidebar-music-track').tap()
    await expect(page).toHaveURL(/\/music$/)
    await expect(page.getByTestId('main-sidebar')).toHaveAttribute(
      'data-open',
      'false',
    )
  })
})
