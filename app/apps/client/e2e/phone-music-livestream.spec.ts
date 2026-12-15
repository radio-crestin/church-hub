import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { expectFitsThePhone, PHONES } from './helpers/phone-fit'
import { stopMusic } from './helpers/stop-music'
import { FAKE_AUDIO_PORT } from '../playwright.config'

/**
 * A phone connected to the church computer: its Music and Live stream pages
 * fit the phone's width, with a finger's 44px targets, and Music is a remote
 * for the computer's player. A tap sends the command to the computer's
 * server, whose audio server plays (the stand-in here); the phone itself
 * never starts a sound.
 */

interface AudioState {
  is_playing: boolean
  volume: number
  current_file: string | null
}

/** Counts the media the page starts itself: it must start none. */
function countMediaPlays() {
  const counter = window as unknown as { mediaPlays: number }
  counter.mediaPlays = 0
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
    counter.mediaPlays += 1
    return play.call(this)
  }
}

const mediaPlays = (page: Page) =>
  page.evaluate(() => (window as unknown as { mediaPlays: number }).mediaPlays)

async function audioState(page: Page): Promise<AudioState> {
  const response = await page.request.get(
    `http://127.0.0.1:${FAKE_AUDIO_PORT}/state`,
  )
  return (await response.json()) as AudioState
}

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())

test.use({ hasTouch: true, isMobile: true })

for (const phone of PHONES) {
  test(`Music and Live stream fit a ${phone.width}px phone, every control a finger wide`, async ({
    page,
  }) => {
    await page.setViewportSize(phone)
    await setAppLanguage(page, 'ro')
    await page.goto('/music')
    await expect(page.getByTestId('music-track-row').first()).toBeVisible({
      timeout: 20_000,
    })
    await expectFitsThePhone(page)
    await page.getByTestId('workspace-tab-library').tap()
    await expectFitsThePhone(page)

    await page.goto('/livestream')
    await expect(
      page.getByRole('button', { name: 'Pornește transmisiunea' }),
    ).toBeVisible({ timeout: 20_000 })
    await expectFitsThePhone(page)
  })
}

test.describe('Music on a phone is a remote for the church computer', () => {
  let volumeBefore: number | undefined
  test.afterEach(async ({ page }) => {
    if (volumeBefore !== undefined) {
      await page.goto('/music')
      await page
        .getByTestId('music-now-playing')
        .getByRole('slider', { name: 'Volume' })
        .fill(String(volumeBefore / 100))
    }
    await stopMusic(page)
  })

  test('play, pause and the volume reach the computer’s player; the phone plays nothing', async ({
    page,
  }) => {
    await page.setViewportSize(PHONES[0])
    await page.addInitScript(countMediaPlays)
    await setAppLanguage(page, 'en')
    await page.goto('/music')
    const row = page
      .getByTestId('music-track-row')
      .filter({ hasText: 'Amazing Grace' })
    await expect(row).toBeVisible({ timeout: 20_000 })
    volumeBefore = (await audioState(page)).volume

    // A tapped hymn plays on the computer.
    await row.tap()
    await expect
      .poll(async () => audioState(page))
      .toMatchObject({ is_playing: true })
    expect((await audioState(page)).current_file).toMatch(/amazing-grace/)
    const playPause = page.getByTestId('music-play-pause')
    await expect(playPause).toHaveAttribute('title', 'Pause')

    // Paused from the phone, it pauses there.
    await playPause.tap()
    await expect
      .poll(async () => (await audioState(page)).is_playing)
      .toBe(false)
    await expect(playPause).toHaveAttribute('title', 'Play')

    // The volume set on the phone is the computer's.
    const volume = page
      .getByTestId('music-now-playing')
      .getByRole('slider', { name: 'Volume' })
    await volume.fill('0.42')
    await expect.poll(async () => (await audioState(page)).volume).toBe(42)

    // Back on, from the phone.
    await playPause.tap()
    await expect
      .poll(async () => (await audioState(page)).is_playing)
      .toBe(true)

    expect(await mediaPlays(page)).toBe(0)
  })
})
