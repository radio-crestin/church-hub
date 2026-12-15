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

const seconds = (shown: string) => {
  const [minutes, secs] = shown.split(':').map(Number)
  return minutes * 60 + secs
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

  test('the row shows it plays, and its pause button never restarts it', async ({
    page,
  }) => {
    const row = await playAmazingGrace(page)
    const toggle = row.getByTestId('music-current-toggle')
    const bars = toggle.getByTestId('music-playing-bars')
    const deck = page.getByTestId('music-now-playing')
    const time = page.getByTestId('music-current-time')

    // At rest the row shows bouncing bars, not a button.
    await page.mouse.move(0, 0)
    await expect(bars).toBeVisible()
    await expect(bars).toHaveAttribute('data-animated', 'true')
    await expect(toggle.locator('svg.lucide-pause')).toBeHidden()

    // Over the row, the bars turn into a pause button.
    await row.hover()
    await expect(toggle.locator('svg.lucide-pause')).toBeVisible()
    await expect(bars).toBeHidden()
    await expect(toggle).toHaveAccessibleName('Pause')

    await expect
      .poll(async () => seconds(await time.innerText()))
      .toBeGreaterThanOrEqual(2)
    const plays = await audioCalls(page, '/play')
    const pauses = await audioCalls(page, '/pause')

    await toggle.click()
    await expect(toggle).toHaveAttribute('data-state', 'paused')
    await expect(toggle).toHaveAccessibleName('Resume')
    await expect(deck.getByTitle('Play')).toBeVisible()
    await expect(row).toHaveAttribute('data-current', 'true')
    await expect.poll(() => audioCalls(page, '/pause')).toBe(pauses + 1)
    const pausedAt = seconds(await time.innerText())
    expect(pausedAt).toBeGreaterThanOrEqual(2)

    // Paused, the bars stand still.
    await page.mouse.move(0, 0)
    await expect(bars).toBeVisible()
    await expect(bars).not.toHaveAttribute('data-animated', 'true')

    // Resuming goes on from where it paused.
    await row.hover()
    await expect(toggle.locator('svg.lucide-play')).toBeVisible()
    await toggle.click()
    await expect(toggle).toHaveAttribute('data-state', 'playing')
    await expect(deck.getByTitle('Pause')).toBeVisible()
    await expect
      .poll(async () => seconds(await time.innerText()))
      .toBeGreaterThan(pausedAt)
    expect(seconds(await time.innerText())).toBeLessThan(pausedAt + 5)
    expect(await audioCalls(page, '/play')).toBe(plays)
  })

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

test.describe('Pause and resume from the playing row on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('the pause button is always shown on the playing row', async ({
    page,
  }) => {
    const row = await playAmazingGrace(page)
    const toggle = row.getByTestId('music-current-toggle')

    // No hover on a touch screen: the button shows, ready to tap.
    await expect(toggle.locator('svg.lucide-pause')).toBeVisible()
    await toggle.tap()
    await expect(toggle).toHaveAttribute('data-state', 'paused')
    await expect(toggle.locator('svg.lucide-play')).toBeVisible()
    await toggle.tap()
    await expect(toggle).toHaveAttribute('data-state', 'playing')
  })
})
