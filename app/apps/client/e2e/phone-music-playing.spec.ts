import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'

/**
 * On a phone, the Music page shows that music is playing: bars bounce in
 * the playing track's tile at the top of the page, and stand down to the
 * note while it is paused. A computer keeps the note.
 */

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
test.afterEach(({ page }) => stopMusic(page))

async function playAmazingGrace(page: Page) {
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  const row = page
    .getByTestId('music-track-row')
    .filter({ hasText: 'Amazing Grace' })
  await expect(row).toBeVisible({ timeout: 20_000 })
  await row.click()
  await expect(row).toHaveAttribute('data-current', 'true')
}

test('a phone: bars bounce in the tile while the track plays', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await playAmazingGrace(page)
  const art = page.getByTestId('music-now-playing-art')
  const bars = art.getByTestId('music-playing-bars')
  await expect(art).toHaveAttribute('data-playing', 'true')
  await expect(bars).toBeVisible()
  await expect(bars).toHaveAttribute('data-animated', 'true')
  await expect(art.locator('svg.lucide-music')).toBeHidden()

  // Paused: the note again, no bars.
  await page.getByTestId('music-play-pause').first().click()
  await expect(art).not.toHaveAttribute('data-playing', 'true')
  await expect(bars).toHaveCount(0)
  await expect(art.locator('svg.lucide-music')).toBeVisible()
})

test('a computer: the tile keeps its note while the track plays', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await playAmazingGrace(page)
  const art = page.getByTestId('music-now-playing-art')
  await expect(art).toHaveAttribute('data-playing', 'true')
  await expect(art.getByTestId('music-playing-bars')).toBeHidden()
  await expect(art.locator('svg.lucide-music')).toBeVisible()
})
