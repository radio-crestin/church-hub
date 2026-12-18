import { expect, type Page, test } from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { waitForApp } from './helpers/web-app'

/**
 * The demo (web and phone, features/demo) plays the sample hymns: its
 * player keeps their time in its in-page server (demoAudioServer), and the
 * page plays their sound from the app's own files (DemoMusicSound,
 * public/sample-hymns), following it: play, seek, pause. It used to keep
 * the time only, in silence.
 */

const publicApp = new PublicAppServer()

interface Sound {
  src: string
  paused: boolean
  currentTime: number
  volume: number
}

const sound = (page: Page): Promise<Sound> =>
  page.getByTestId('demo-music-sound').evaluate((audio: HTMLAudioElement) => ({
    src: audio.currentSrc,
    paused: audio.paused,
    currentTime: audio.currentTime,
    volume: audio.volume,
  }))

test.describe('The demo plays the sample hymns', () => {
  test.beforeAll(async () => {
    // The public app's build (the whole app and its server) takes a while.
    test.setTimeout(300_000)
    await publicApp.start()
  })

  test.afterAll(async () => {
    await publicApp.stop()
  })

  test('a hymn plays in the page, seeks and pauses with the demo’s player', async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`${publicApp.url}/demo?lang=en`)
    await waitForApp(page)
    await page.getByRole('link', { name: 'Music' }).first().click()
    const row = page
      .getByTestId('music-track-row')
      .filter({ hasText: 'Amazing Grace' })
    await expect(row).toBeVisible({ timeout: 30_000 })
    // The page says where its music plays.
    await expect(
      page.getByText('In the demo, the music plays on this device.'),
    ).toBeVisible()

    await test.step('a tapped hymn plays its sound', async () => {
      await row.click()
      // Its first tap played a moment of silence, to be allowed sound.
      await expect
        .poll(() => sound(page), { timeout: 15_000 })
        .toMatchObject({
          src: expect.stringMatching(/\/sample-hymns\/01-amazing-grace\.mp3$/),
          paused: false,
        })
      const playing = await sound(page)
      const at = playing.currentTime
      await expect
        .poll(async () => (await sound(page)).currentTime)
        .toBeGreaterThan(at + 1)
    })

    await test.step('it seeks where the player seeks', async () => {
      await page.getByTestId('music-progress').fill('60')
      await expect
        .poll(async () => (await sound(page)).currentTime)
        .toBeGreaterThanOrEqual(59)
      expect((await sound(page)).paused).toBe(false)
    })

    await test.step('it pauses with the player', async () => {
      await page.getByTestId('music-play-pause').click()
      await expect.poll(async () => (await sound(page)).paused).toBe(true)
    })

    await test.step('the hymns are served as audio, as nginx serves them', async () => {
      const response = await page.request.get(
        `${publicApp.url}/sample-hymns/01-amazing-grace.mp3`,
      )
      expect(response.headers()['content-type']).toBe('audio/mpeg')
    })
  })
})
