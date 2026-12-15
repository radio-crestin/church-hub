import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startFakeAudioServer } from './helpers/fake-audio'
import { stopMusic } from './helpers/stop-music'
import { FAKE_AUDIO_PORT } from '../playwright.config'

/**
 * The Music page, laid out like the Songs page: the library's views on the
 * left, one track list searched across everything, the player on the right.
 * The suite's server plays through a stand-in audio server this spec starts
 * (helpers/fake-audio-server.ts), so a click really starts a track and counts it.
 *
 * The library is the bundled sample hymns. Play counts add up across runs,
 * so each test reads them before it acts.
 */

const TRACK_SECONDS = 180 // the stand-in's track length

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
// The next spec on this server starts with no music playing.
test.afterEach(({ page }) => stopMusic(page))

const AMAZING = 'Amazing Grace'
const NEARER = 'Nearer, My God, to Thee'
const BURG = 'Ein feste Burg ist unser Gott'

interface Track {
  id: number
  title: string | null
  playCount: number
}

async function tracksByTitle(
  request: APIRequestContext,
): Promise<Map<string, Track>> {
  const response = await request.get('/api/music/files')
  const { data } = (await response.json()) as { data: Track[] }
  return new Map(data.map((track) => [track.title ?? '', track]))
}

async function seeksSent(page: Page): Promise<number[]> {
  const response = await page.request.get(
    `http://127.0.0.1:${FAKE_AUDIO_PORT}/calls`,
  )
  const calls = (await response.json()) as {
    path: string
    body: { time?: number }
  }[]
  return calls.filter((call) => call.path === '/seek').map((c) => c.body.time!)
}

const seconds = (shown: string) => {
  const [minutes, secs] = shown.split(':').map(Number)
  return minutes * 60 + secs
}

const row = (page: Page, title: string) =>
  page.getByTestId('music-track-row').filter({ hasText: title })

async function openMusic(page: Page) {
  await page.goto('/music')
  await expect(page.getByTestId('music-track-row')).toHaveCount(3, {
    timeout: 20_000,
  })
}

async function clearQueue(page: Page) {
  const clear = page.getByTestId('music-clear-queue')
  if (await clear.isVisible()) await clear.click()
  await expect(page.getByTestId('music-queue-item')).toHaveCount(0)
}

async function queueTitles(page: Page): Promise<string[]> {
  return page.getByTestId('music-queue-item').allInnerTexts()
}

test.describe('Music page', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test('a click plays the track and counts it, a drag seeks once, and the queue order decides what plays next', async ({
    page,
    request,
  }) => {
    const before = (await tracksByTitle(request)).get(AMAZING)!
    await openMusic(page)
    await clearQueue(page)

    await row(page, AMAZING).click()

    await expect(row(page, AMAZING)).toHaveAttribute('data-current', 'true')
    await expect(page.getByTestId('workspace-panel-player')).toContainText(
      AMAZING,
    )
    await expect(
      row(page, AMAZING).getByTestId('music-track-plays'),
    ).toHaveText(String(before.playCount + 1))
    await expect(
      row(page, AMAZING).getByTestId('music-track-last-played'),
    ).toHaveText('today')

    // Recently played lists it, the last played first.
    await page.getByTestId('music-view-recent').click()
    await expect(page.getByTestId('music-track-title').first()).toHaveText(
      AMAZING,
    )

    await test.step('a drag along the progress bar seeks once, where it ends', async () => {
      // Each seek made the desktop player jump and click (T-904).
      const bar = page.getByTestId('music-progress')
      const time = page.getByTestId('music-current-time')
      await expect(bar).toHaveAttribute('max', String(TRACK_SECONDS))
      const box = (await bar.boundingBox())!
      const y = box.y + box.height / 2
      const seeksBefore = (await seeksSent(page)).length
      await page.mouse.move(box.x + box.width * 0.1, y)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width * 0.5, y, { steps: 15 })
      // Mid-drag the time follows the thumb, and nothing was sought yet.
      await expect
        .poll(async () => seconds(await time.innerText()))
        .toBeGreaterThan(70)
      await page.mouse.move(box.x + box.width * 0.8, y, { steps: 15 })
      expect((await seeksSent(page)).length).toBe(seeksBefore)
      await page.mouse.up()
      await expect
        .poll(async () => (await seeksSent(page)).length)
        .toBe(seeksBefore + 1)
      const target = (await seeksSent(page)).at(-1)!
      expect(target).toBeGreaterThan(TRACK_SECONDS * 0.7)
      expect(target).toBeLessThan(TRACK_SECONDS * 0.9)
      // Playing goes on from there.
      await expect
        .poll(async () => seconds(await time.innerText()))
        .toBeGreaterThan(target)
      expect(seconds(await time.innerText())).toBeLessThan(target + 5)
    })

    await page.getByTestId('music-view-all').click()
    await clearQueue(page)

    // One track plays; two wait in the queue.
    await row(page, NEARER).click()
    await expect(page.getByTestId('music-queue-item')).toHaveCount(1)
    await row(page, AMAZING).getByTestId('music-track-queue').click()
    await row(page, BURG).getByTestId('music-track-queue').click()
    await expect(page.getByTestId('music-queue-item')).toHaveCount(3)

    // Amazing Grace was played above, the Burg hymn never.
    const plays = await tracksByTitle(request)
    expect(plays.get(AMAZING)!.playCount).toBeGreaterThan(
      plays.get(BURG)!.playCount,
    )
    const order = page.getByTestId('music-queue-order')

    await order.getByRole('radio', { name: 'Least played' }).click()
    await expect(
      order.getByRole('radio', { name: 'Least played' }),
    ).toHaveAttribute('aria-checked', 'true')
    // The playing track keeps its place; only what comes after it moves.
    await expect
      .poll(() => queueTitles(page))
      .toEqual([
        expect.stringContaining(NEARER),
        expect.stringContaining(BURG),
        expect.stringContaining(AMAZING),
      ])

    await order.getByRole('radio', { name: 'Most played' }).click()
    await expect
      .poll(() => queueTitles(page))
      .toEqual([
        expect.stringContaining(NEARER),
        expect.stringContaining(AMAZING),
        expect.stringContaining(BURG),
      ])

    // Back in the order they were added.
    await order.getByRole('radio', { name: 'In order' }).click()
    await expect
      .poll(() => queueTitles(page))
      .toEqual([
        expect.stringContaining(NEARER),
        expect.stringContaining(AMAZING),
        expect.stringContaining(BURG),
      ])

    await order.getByRole('radio', { name: 'Random' }).click()
    await expect(order.getByRole('radio', { name: 'Random' })).toHaveAttribute(
      'aria-checked',
      'true',
    )
    await expect(page.getByTestId('music-queue-item').first()).toContainText(
      NEARER,
    )
    await expect(page.getByTestId('music-queue-item')).toHaveCount(3)

    // Leave the next tests the default order.
    await order.getByRole('radio', { name: 'In order' }).click()
    await expect(
      order.getByRole('radio', { name: 'In order' }),
    ).toHaveAttribute('aria-checked', 'true')
  })
})
