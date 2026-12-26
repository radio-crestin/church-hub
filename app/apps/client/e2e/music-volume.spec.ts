import {
  type Browser,
  type BrowserContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import { startFakeAudioServer } from './helpers/fake-audio'
import { SERVER_PORT } from '../playwright.config'

/**
 * The music's volume (CH-396): a slider a thumb can drag on a phone, the same
 * volume on every device, Stop that fades out, the volume at 0 after a stop
 * or a pause when asked, and the music's volume and Windows' as one.
 *
 * Its own server and stand-in audio server, one with a system volume as on
 * Windows, so its settings reach no other spec. How the fades sound is the
 * desktop player's own (tauri/src/audio/fader.rs).
 */

// Off the worker's port block, like the extra server's own port (+600).
const AUDIO_PORT = SERVER_PORT + 610
const AUDIO = `http://127.0.0.1:${AUDIO_PORT}`
const PHONE = { width: 390, height: 844 }
/** How late the player's answers reach the phone, as on a weak Wi-Fi. */
const PHONE_LAG_MS = 300

test.describe.configure({ mode: 'serial', timeout: 120_000 })

let server: ExtraServer
let storageState: Awaited<ReturnType<BrowserContext['storageState']>>
let stopAudio: (() => void) | undefined
const contexts: BrowserContext[] = []

test.beforeAll(async () => {
  server = new ExtraServer()
  await server.start({ CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) })
  const api = await server.adminRequest()
  storageState = await api.storageState()
  await api.dispose()
})

test.afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()))
  stopAudio?.()
  stopAudio = undefined
})

test.afterAll(() => server?.dispose())

async function open(
  browser: Browser,
  path: string,
  { phone = false }: { phone?: boolean } = {},
): Promise<Page> {
  const context = await browser.newContext({
    baseURL: server.baseURL,
    storageState,
    ...(phone ? { viewport: PHONE, isMobile: true, hasTouch: true } : {}),
  })
  contexts.push(context)
  const page = await context.newPage()
  await setAppLanguage(page, 'en')
  if (phone) await delayAnswers(page)
  await page.goto(path)
  return page
}

/** Each message from the server reaches the page late, in its order. */
const delayAnswers = (page: Page) =>
  page.routeWebSocket(/.*/, (socket) => {
    const toServer = socket.connectToServer()
    toServer.onMessage((message) => {
      setTimeout(() => socket.send(message), PHONE_LAG_MS)
    })
  })

const volumeOn = (page: Page) =>
  page.getByTestId('music-now-playing').getByRole('slider', { name: 'Volume' })
const playPause = (page: Page) => page.getByTestId('music-play-pause')
const stop = (page: Page) => page.getByTestId('music-stop')

interface Call {
  path: string
  body: { level?: number; fadeSeconds?: number }
}

async function audioCalls(page: Page, path: string): Promise<Call['body'][]> {
  const calls = (await (
    await page.request.get(`${AUDIO}/calls`)
  ).json()) as Call[]
  return calls.filter((call) => call.path === path).map((call) => call.body)
}

const audioState = async (page: Page) =>
  (await (await page.request.get(`${AUDIO}/state`)).json()) as {
    is_playing: boolean
    is_stopping: boolean
    volume: number
    current_file: string | null
  }

async function startPlaying(page: Page) {
  await page
    .getByTestId('music-track-row')
    .filter({ hasText: 'Amazing Grace' })
    .getByText('Amazing Grace')
    .click({ timeout: 20_000 })
  await expect(playPause(page)).toHaveAccessibleName('Pause')
}

/**
 * Drags the slider's handle in small steps: it stays under the finger at each
 * one, whatever the player still answers. Returns each value it showed.
 */
async function drag(
  page: Page,
  slider: Locator,
  { from, to }: { from: number; to: number },
): Promise<number[]> {
  const box = (await slider.boundingBox())!
  const handle = 28
  const x = (volume: number) =>
    box.x + handle / 2 + (box.width - handle) * volume
  const y = box.y + box.height / 2
  const shown: number[] = []
  await page.mouse.move(x(from), y)
  await page.mouse.down()
  const steps = 25
  for (let step = 1; step <= steps; step++) {
    const finger = from + ((to - from) * step) / steps
    await page.mouse.move(x(finger), y)
    const value = Number(await slider.inputValue())
    expect(
      Math.abs(value - finger),
      `the handle is at ${value}, the finger at ${finger}`,
    ).toBeLessThan(0.03)
    shown.push(value)
  }
  await page.mouse.up()
  // The player's answers come back now: none may take the handle back.
  for (let i = 0; i < (2 * PHONE_LAG_MS) / 50; i++) {
    shown.push(Number(await slider.inputValue()))
    await page.waitForTimeout(50)
  }
  return shown
}

test('a thumb drags the volume on a phone, and every device shows it', async ({
  browser,
}) => {
  stopAudio = await startFakeAudioServer(AUDIO_PORT)
  const pc = await open(browser, '/music')
  await startPlaying(pc)
  const phone = await open(browser, '/music', { phone: true })
  const slider = volumeOn(phone)
  await expect(slider).toBeVisible({ timeout: 20_000 })

  const box = (await slider.boundingBox())!
  expect(box.height, 'tall enough for a thumb').toBeGreaterThanOrEqual(44)
  expect(box.width, 'wide enough to be precise').toBeGreaterThanOrEqual(200)

  await slider.fill('0.2')
  await expect(volumeOn(pc)).toHaveValue('0.2')
  const shown = await drag(phone, slider, { from: 0.2, to: 0.9 })
  expect(
    shown.every((value, i) => i === 0 || value >= shown[i - 1]),
    `the handle jumped back: ${shown.join(' ')}`,
  ).toBe(true)
  const last = shown[shown.length - 1]
  expect(last).toBeGreaterThan(0.85)
  await expect(volumeOn(pc)).toHaveValue(String(last))
  await expect
    .poll(async () => (await audioState(pc)).volume)
    .toBe(Math.round(last * 100))

  // And back: a volume set on the computer shows on the phone.
  await volumeOn(pc).fill('0.35')
  await expect(slider).toHaveValue('0.35')
})

test('Stop fades out for as long as the settings say; Play brings the music back', async ({
  browser,
}) => {
  stopAudio = await startFakeAudioServer(AUDIO_PORT)
  const settings = await open(browser, '/settings/music')
  await settings.getByTestId('music-stop-fade').click()
  await settings.getByRole('option', { name: '5 seconds', exact: true }).click()

  const page = await open(browser, '/music')
  await startPlaying(page)
  await volumeOn(page).fill('0.6')
  const played = (await audioCalls(page, '/play')).length

  await stop(page).click()
  await expect(page.getByTestId('music-now-playing-title')).toHaveText(
    'Stopping…',
  )
  expect((await audioState(page)).is_stopping).toBe(true)
  expect((await audioCalls(page, '/stop')).at(-1)).toEqual({ fadeSeconds: 5 })
  await expect(volumeOn(page)).toHaveValue('0.6')

  // Play during the fade goes on with the same track, not from its start.
  await expect(playPause(page)).toHaveAccessibleName('Play')
  await playPause(page).click()
  await expect(playPause(page)).toHaveAccessibleName('Pause')
  expect(await audioState(page)).toMatchObject({
    is_playing: true,
    is_stopping: false,
    volume: 60,
  })
  expect(await audioCalls(page, '/play')).toHaveLength(played)

  // Left alone, the fade ends with nothing playing and the volume as it was.
  await stop(page).click()
  await expect(stop(page)).toBeHidden({ timeout: 10_000 })
  expect((await audioState(page)).current_file).toBeNull()
  await expect(volumeOn(page)).toHaveValue('0.6')

  // A second stop ends the fade at once.
  await startPlaying(page)
  await stop(page).click()
  await expect.poll(async () => (await audioState(page)).is_stopping).toBe(true)
  await stop(page).click()
  await expect(stop(page)).toBeHidden({ timeout: 2000 })

  // No fade: the music ends at once.
  await settings.getByTestId('music-stop-fade').click()
  await settings.getByRole('option', { name: 'At once' }).click()
  await expect(settings.getByTestId('music-stop-fade')).toHaveText(/At once/)
  await startPlaying(page)
  await stop(page).click()
  await expect(stop(page)).toBeHidden({ timeout: 2000 })
  expect((await audioCalls(page, '/stop')).at(-1)?.fadeSeconds).toBeUndefined()
})

test('the volume goes to 0 after a pause or a stop, once asked for', async ({
  browser,
}) => {
  stopAudio = await startFakeAudioServer(AUDIO_PORT)
  const page = await open(browser, '/music')
  await startPlaying(page)
  await volumeOn(page).fill('0.5')
  await playPause(page).click()
  await expect(playPause(page)).toHaveAccessibleName('Play')
  await expect(volumeOn(page)).toHaveValue('0.5')

  const settings = await open(browser, '/settings/music')
  const zero = settings.getByTestId('music-zero-after-stop')
  await expect(zero).not.toBeChecked()
  await zero.click()
  await expect(zero).toBeChecked()

  await playPause(page).click()
  await expect(playPause(page)).toHaveAccessibleName('Pause')
  await playPause(page).click()
  await expect(volumeOn(page)).toHaveValue('0')
  await expect.poll(async () => (await audioState(page)).volume).toBe(0)

  await playPause(page).click()
  await expect(playPause(page)).toHaveAccessibleName('Pause')
  await volumeOn(page).fill('0.5')
  await stop(page).click()
  await expect(stop(page)).toBeHidden()
  await expect(volumeOn(page)).toHaveValue('0')

  await zero.click()
  await expect(zero).not.toBeChecked()
})

test('the music and Windows share one volume, both ways, without chasing each other', async ({
  browser,
}) => {
  // Started again with a system volume to follow, as the app on Windows.
  await server.stop()
  stopAudio = await startFakeAudioServer(AUDIO_PORT, { systemVolume: true })
  await server.start({ CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) })

  const page = await open(browser, '/music')
  const settings = await open(browser, '/settings/music')
  const sync = settings.getByTestId('music-sync-system-volume')
  await expect(sync).not.toBeChecked({ timeout: 20_000 })
  await volumeOn(page).fill('0.4')
  await expect.poll(async () => (await audioState(page)).volume).toBe(40)
  expect(await audioCalls(page, '/system-volume')).toEqual([])

  // On: Windows takes the music's volume, and does the loudness alone.
  await sync.click()
  await expect(sync).toBeChecked()
  await expect
    .poll(() => audioCalls(page, '/system-volume'))
    .toEqual([{ level: 40 }])
  await expect.poll(async () => (await audioState(page)).volume).toBe(100)

  // Moved in Windows: every page follows, and nothing is sent back.
  await page.request.post(`${AUDIO}/windows-slider`, { data: { level: 23 } })
  await expect(volumeOn(page)).toHaveValue('0.23')
  // Nothing may be sent back: longer than a move takes to go round.
  await page.waitForTimeout(1000)
  await expect(volumeOn(page)).toHaveValue('0.23')
  expect(await audioCalls(page, '/system-volume')).toHaveLength(1)

  // Moved here: Windows follows, and it stays where it was left.
  await volumeOn(page).fill('0.71')
  await expect
    .poll(async () => (await audioCalls(page, '/system-volume')).at(-1))
    .toEqual({ level: 71 })
  // Nothing may be sent back: longer than a move takes to go round.
  await page.waitForTimeout(1000)
  await expect(volumeOn(page)).toHaveValue('0.71')
  expect(await audioCalls(page, '/system-volume')).toHaveLength(2)

  // Off: each has its own volume again.
  await sync.click()
  await expect(sync).not.toBeChecked()
  await expect.poll(async () => (await audioState(page)).volume).toBe(71)
  await volumeOn(page).fill('0.3')
  await expect.poll(async () => (await audioState(page)).volume).toBe(30)
  expect(await audioCalls(page, '/system-volume')).toHaveLength(2)
})

test('where the system’s volume can’t be followed, the setting is not shown', async ({
  browser,
}) => {
  await server.stop()
  stopAudio = await startFakeAudioServer(AUDIO_PORT)
  await server.start({ CHURCH_HUB_AUDIO_SERVER_PORT: String(AUDIO_PORT) })
  const settings = await open(browser, '/settings/music')
  await expect(settings.getByTestId('music-stop-fade')).toBeEnabled({
    timeout: 20_000,
  })
  await expect(settings.getByTestId('music-zero-after-stop')).toBeVisible()
  await expect(settings.getByTestId('music-sync-system-volume')).toHaveCount(0)
})
