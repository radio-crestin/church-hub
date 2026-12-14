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
 * Music after the desktop app restarts (its server and its audio server both
 * start again):
 * - Play plays the track the player shows, and keeps playing. It used to stop
 *   at once: the server restored the last track but only told the new audio
 *   server, which held no track, to resume.
 * - The volume stays the one last set, through a reload and a restart, also
 *   while the audio server is not up yet (it showed 0 until a first command),
 *   and the audio server gets it once it is.
 */

// Off the worker's port block, like the extra server's own port (+600).
const AUDIO_PORT = SERVER_PORT + 610
const AUDIO_ENV = { CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) }
const AMAZING = 'Amazing Grace'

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
  await expect(trackRow(page)).toBeVisible({ timeout: 30_000 })
  return page
}

const trackRow = (page: Page) =>
  page.getByTestId('music-track-row').filter({ hasText: AMAZING })
const playPause = (page: Page) => page.getByTestId('music-play-pause')
const volume = (page: Page) =>
  page.getByTestId('music-now-playing').getByRole('slider', { name: 'Volume' })

async function audioState(page: Page): Promise<AudioState> {
  const response = await page.request.get(
    `http://127.0.0.1:${AUDIO_PORT}/state`,
  )
  return (await response.json()) as AudioState
}

test('Play after a restart plays the track shown and keeps playing', async ({
  browser,
}) => {
  await startAudioServer()
  const before = await openMusic(browser)
  await trackRow(before).click()
  await expect(trackRow(before)).toHaveAttribute('data-current', 'true')
  await expect(playPause(before)).toHaveAttribute('title', 'Pause')
  await playPause(before).click()
  await expect(playPause(before)).toHaveAttribute('title', 'Play')

  await restartApp({ audioServerFirst: true })
  const page = await openMusic(browser)
  await expect(trackRow(page)).toHaveAttribute('data-current', 'true')
  await expect(playPause(page)).toHaveAttribute('title', 'Play')

  await playPause(page).click()
  await expect
    .poll(async () => (await audioState(page)).current_file ?? '')
    .toContain('amazing-grace')
  // It keeps playing: it used to turn back to Play within half a second.
  for (let i = 0; i < 6; i++) {
    await expect(playPause(page)).toHaveAttribute('title', 'Pause')
    expect((await audioState(page)).is_playing).toBe(true)
    await page.waitForTimeout(500)
  }
})

test('the volume stays the one last set, through a reload and a restart', async ({
  browser,
}) => {
  await startAudioServer()
  const page = await openMusic(browser)
  await volume(page).fill('0.37')
  await expect.poll(async () => (await audioState(page)).volume).toBe(37)

  await page.reload()
  await expect(volume(page)).toHaveValue('0.37')

  // The server starts before its audio server, as when the desktop shell
  // is still starting: the player has the saved volume all the same.
  await restartApp({ audioServerFirst: false })
  const restarted = await openMusic(browser)
  await expect(volume(restarted)).toHaveValue('0.37')

  // Once the audio server is up, it plays at that volume.
  await startAudioServer()
  await playPause(restarted).click()
  await expect
    .poll(async () => audioState(restarted))
    .toMatchObject({ is_playing: true, volume: 37 })
  await expect(volume(restarted)).toHaveValue('0.37')
})
