import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { startFakeAudioServer } from './helpers/fake-audio'
import { SERVER_PORT } from '../playwright.config'

/**
 * Music from a playlist, after the desktop app restarts (its server and its
 * audio server both start again):
 * - Play plays the queue's track and keeps playing. It used to stop at once:
 *   the server restored the last track but only told the new audio server,
 *   which held no track, to resume.
 * - The queue can repeat: after its last track, its first plays again; when
 *   it doesn't, the music stops there. The choice is kept.
 * - The volume stays the one last set through a restart, also while the
 *   audio server is not up yet (it showed 0 until a first command).
 *
 * Its own server, restarted here, so no other spec finds music playing
 * (no stopMusic needed).
 */

// Off the worker's port block, like the extra server's own port (+600).
const AUDIO_PORT = SERVER_PORT + 610
const AUDIO_ENV = { CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) }
const TRACK_SECONDS = 180 // the stand-in's track length

interface AudioState {
  is_playing: boolean
  volume: number
  current_file: string | null
}

test.describe.configure({ mode: 'serial', timeout: 300_000 })

let server: ExtraServer
let storageState: Awaited<ReturnType<BrowserContext['storageState']>>
let stopAudio: (() => void) | undefined
let context: BrowserContext | undefined

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start(AUDIO_ENV)
  const api = await server.adminRequest()
  storageState = await api.storageState()
  await api.dispose()
})

test.afterAll(async () => {
  await context?.close()
  stopAudio?.()
  await server?.dispose()
})

async function startAudioServer() {
  stopAudio?.()
  stopAudio = await startFakeAudioServer(AUDIO_PORT)
}

/** Quits the app and starts it again: its audio server first, or later. */
async function restartApp({ audioServerFirst }: { audioServerFirst: boolean }) {
  await context?.close()
  context = undefined
  stopAudio?.()
  stopAudio = undefined
  await server.stop()
  if (audioServerFirst) await startAudioServer()
  await server.start(AUDIO_ENV)
}

async function openMusic(browser: Browser): Promise<Page> {
  context ??= await browser.newContext({
    baseURL: server.baseURL,
    storageState,
    viewport: { width: 1440, height: 900 },
  })
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  await page.goto('/music')
  await expect(page.getByTestId('music-track-row').first()).toBeVisible({
    timeout: 30_000,
  })
  return page
}

const playPause = (page: Page) => page.getByTestId('music-play-pause')
const queueItems = (page: Page) => page.getByTestId('music-queue-item')
const volume = (page: Page) =>
  page.getByTestId('music-now-playing').getByRole('slider', { name: 'Volume' })

async function audioState(page: Page): Promise<AudioState> {
  const response = await page.request.get(
    `http://127.0.0.1:${AUDIO_PORT}/state`,
  )
  return (await response.json()) as AudioState
}

/** Playing, and still playing 3 s on: it used to turn back to Play at once. */
async function expectKeepsPlaying(page: Page) {
  await expect.poll(async () => (await audioState(page)).is_playing).toBe(true)
  for (let i = 0; i < 6; i++) {
    await expect(playPause(page)).toHaveAccessibleName('Pause')
    expect((await audioState(page)).is_playing).toBe(true)
    // It keeps playing: looked at for three seconds.
    await page.waitForTimeout(500)
  }
}

/** Plays the queue's last track and lets it run to its end. */
async function playLastTrackToItsEnd(page: Page) {
  await queueItems(page).last().click()
  await expect(queueItems(page).last()).toHaveAttribute('data-current', 'true')
  await page.getByTestId('music-progress').fill(String(TRACK_SECONDS - 1.5))
}

test('a playlist played from the queue keeps playing, repeats when asked, and keeps its place, repeat and volume through a restart', async ({
  browser,
}) => {
  await startAudioServer()
  const before = await openMusic(browser)
  const files = (await (await before.request.get('/api/music/files')).json())
    .data as { id: number }[]
  const playlist = (
    await (
      await before.request.post('/api/music/playlists', {
        data: { name: 'Sunday hymns' },
      })
    ).json()
  ).data as { id: number }
  for (const file of files.slice(0, 3)) {
    await before.request.post(`/api/music/playlists/${playlist.id}/items`, {
      data: { fileId: file.id },
    })
  }

  await before.reload()
  await before.getByTestId(`music-view-playlist-${playlist.id}`).click()
  const playlistRows = before
    .getByTestId('music-view')
    .getByTestId('music-track-row')
  await expect(playlistRows).toHaveCount(3)
  await before.getByTestId('music-view-actions').click()
  await before.getByTestId('music-view-queue-all').click()
  await expect(queueItems(before)).toHaveCount(3)

  await playPause(before).click()
  await expect(queueItems(before).first()).toHaveAttribute(
    'data-current',
    'true',
  )
  await expectKeepsPlaying(before)

  await test.step('the queue stops after its last track, or repeats when asked', async () => {
    const loop = before.getByTestId('music-loop')
    await expect(loop).toHaveAttribute('aria-pressed', 'false')
    await playLastTrackToItsEnd(before)
    await expect(playPause(before)).toHaveAccessibleName('Play', {
      timeout: 10_000,
    })
    await expect(
      before.locator('[data-testid="music-queue-item"][data-current]'),
    ).toHaveCount(0)

    await loop.click()
    await expect(loop).toHaveAttribute('aria-pressed', 'true')
    await playLastTrackToItsEnd(before)
    await expect(queueItems(before).first()).toHaveAttribute(
      'data-current',
      'true',
      { timeout: 10_000 },
    )
  })

  // A track picked in the playlist plays from its place in the queue.
  await playlistRows.nth(1).click()
  await expect(queueItems(before).nth(1)).toHaveAttribute(
    'data-current',
    'true',
  )
  await volume(before).fill('0.37')
  await expect.poll(async () => (await audioState(before)).volume).toBe(37)
  // Pressed before the picked track started, the button would still mean Play.
  await expect(playPause(before)).toHaveAccessibleName('Pause')
  await playPause(before).click()
  await expect(playPause(before)).toHaveAccessibleName('Play')

  // The server starts before its audio server, as when the desktop shell
  // is still starting: the player has the saved volume all the same.
  await restartApp({ audioServerFirst: false })
  const page = await openMusic(browser)
  await expect(queueItems(page).nth(1)).toHaveAttribute('data-current', 'true')
  await expect(playPause(page)).toHaveAccessibleName('Play')
  await expect(page.getByTestId('music-loop')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(volume(page)).toHaveValue('0.37')

  // Once the audio server is up, Play plays at that volume, and keeps playing.
  await startAudioServer()
  await playPause(page).click()
  await expect
    .poll(async () => audioState(page))
    .toMatchObject({ is_playing: true, volume: 37 })
  await expectKeepsPlaying(page)
  await expect(volume(page)).toHaveValue('0.37')
})
