import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'
import { FAKE_AUDIO_PORT } from '../playwright.config'

/**
 * The server follows the audio player only while music plays (T-261): it
 * asks for the player's state twice a second while a track plays, and for
 * two seconds after a command, then stops. Paused or stopped, nothing
 * changes there, so it asks nothing (it used to, twice a second forever).
 * The stand-in audio server (helpers/fake-audio-server.ts) counts the asks.
 */

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
// Left playing, its bar stands over the pages of the specs after this one.
test.afterEach(({ page }) => stopMusic(page))

async function statePolls(page: Page): Promise<number> {
  const response = await page.request.get(
    `http://127.0.0.1:${FAKE_AUDIO_PORT}/polls`,
  )
  return ((await response.json()) as { state: number }).state
}

/** How often the server asked for the player's state over `ms`. */
async function pollsOver(page: Page, ms: number): Promise<number> {
  const before = await statePolls(page)
  await page.waitForTimeout(ms)
  return (await statePolls(page)) - before
}

test.use({ viewport: { width: 1440, height: 900 } })

test('the player is followed while it plays, and left alone once paused', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  const row = page
    .getByTestId('music-track-row')
    .filter({ hasText: 'Amazing Grace' })
  await expect(row).toBeVisible({ timeout: 20_000 })
  await row.click()
  const toggle = row.getByTestId('music-current-toggle')
  await expect(toggle).toHaveAttribute('data-state', 'playing')

  // Playing: about two asks a second.
  expect(await pollsOver(page, 3_000)).toBeGreaterThanOrEqual(4)

  await row.hover()
  await toggle.click()
  await expect(toggle).toHaveAttribute('data-state', 'paused')
  // The two seconds after the command go by...
  await page.waitForTimeout(2_500)
  // ...then nothing more is asked while it stays paused.
  expect(await pollsOver(page, 4_000)).toBe(0)

  // Resumed, it is followed again.
  await row.hover()
  await toggle.click()
  await expect(toggle).toHaveAttribute('data-state', 'playing')
  expect(await pollsOver(page, 3_000)).toBeGreaterThanOrEqual(4)
})
