import { expect, type Locator, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'
import { FAKE_AUDIO_PORT } from '../playwright.config'

/**
 * The track that is playing shows it in its row, in the track list and the
 * queue: bars beside the title that bounce while it plays and stand still
 * while it is paused. Over the row (or on keyboard focus, or always on a
 * touch screen) the bars turn into a pause button, then a resume button,
 * which pause and resume the track where it is, never starting it over.
 * The stand-in audio server (helpers/fake-audio-server.ts) lists the
 * commands it gets, so a restart would show as a second /play.
 */

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
// The next spec on this server starts with no music playing.
test.afterEach(({ page }) => stopMusic(page))

const AMAZING = 'Amazing Grace'

async function audioCalls(page: Page, path: string): Promise<number> {
  const response = await page.request.get(
    `http://127.0.0.1:${FAKE_AUDIO_PORT}/calls`,
  )
  const calls = (await response.json()) as { path: string }[]
  return calls.filter((call) => call.path === path).length
}

async function playAmazingGrace(page: Page): Promise<Locator> {
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  const row = page.getByTestId('music-track-row').filter({ hasText: AMAZING })
  await expect(row).toBeVisible({ timeout: 20_000 })
  await row.click()
  await expect(row).toHaveAttribute('data-current', 'true')
  await expect(row.getByTestId('music-current-toggle')).toHaveAttribute(
    'data-state',
    'playing',
  )
  return row
}

test.describe('Pause and resume from the playing row (desktop)', () => {
  test.use({ viewport: { width: 1440, height: 900 } })

  test('the queue item pauses too, and so does the keyboard', {
    tag: '@smoke',
  }, async ({ page }) => {
    const row = await playAmazingGrace(page)
    const queued = page
      .getByTestId('music-queue-item')
      .filter({ hasText: AMAZING })
    const queueToggle = queued.getByTestId('music-current-toggle')
    const plays = await audioCalls(page, '/play')

    await queued.hover()
    await expect(queueToggle.locator('svg.lucide-pause')).toBeVisible()
    await queueToggle.click()
    await expect(queueToggle).toHaveAttribute('data-state', 'paused')
    await expect(row.getByTestId('music-current-toggle')).toHaveAttribute(
      'data-state',
      'paused',
    )

    // From the row, Tab reaches its button and Enter resumes.
    await row.focus()
    await page.keyboard.press('Tab')
    await expect(row.getByTestId('music-current-toggle')).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(queueToggle).toHaveAttribute('data-state', 'playing')
    expect(await audioCalls(page, '/play')).toBe(plays)
  })
})
