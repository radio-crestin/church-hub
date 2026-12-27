import { join } from 'node:path'
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { ExtraServer } from './helpers/extra-server'
import {
  FAKE_CAMERA,
  FAKE_MICROPHONE,
  fakeCaptureDevices,
} from './helpers/fake-capture-devices'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { selectOption } from './helpers/select-option'

/**
 * The Camera source when its camera or microphone doesn't open: the page
 * names the device, says why and what to do, and FFmpeg's own words stay in
 * the server's log. The devices are stand-ins (fakeCaptureDevices), so it
 * runs on Linux; each OS's words are in stream-engine-device-lists.api.spec.ts.
 */

const FFMPEG_WORDS = /Error opening|Input\/output|ioctl|VIDIOC|\/dev\/video/

let server: ExtraServer
let devices: ReturnType<typeof fakeCaptureDevices>
let obs: MockObs
let api: APIRequestContext
let context: BrowserContext
let page: Page

test.describe.configure({ mode: 'serial' })
test.setTimeout(180_000)
test.skip(process.platform !== 'linux', 'the stand-in devices are V4L2')

const start = () => api.post('/api/livestream/obs/stream/start')
const engine = async () =>
  (await (await api.get('/api/livestream/source/status')).json()).data
const saveCamera = async (camera: object) => {
  const saved = await api.put('/api/livestream/source/config', {
    data: { source: 'camera', camera },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
}

/** Starts the stream and gives what the start answers is wrong. */
async function problemOfStart() {
  const started = await start()
  const body = await started.json()
  expect(started.status(), JSON.stringify(body)).toBe(500)
  expect(body.error).not.toMatch(FFMPEG_WORDS)
  return body.problem
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  server = new ExtraServer()
  devices = fakeCaptureDevices(server.dataDir)
  obs = await startMockObs()
  await server.start({
    ...devices.env,
    CHURCH_HUB_STREAMS_DIR: join(server.dataDir, 'streams'),
  })
  api = await server.adminRequest()
  context = await browser.newContext({
    baseURL: server.baseURL,
    storageState: await api.storageState(),
  })
  page = await context.newPage()
})

test.afterAll(async () => {
  await context?.close()
  await api?.dispose()
  await server?.dispose()
  await obs?.close()
})

test('a camera OBS uses: the page names both, in English and Romanian, and another source clears it', async () => {
  // Picked on the page: its name is kept for when it is unplugged.
  await page.goto('/settings/livestream/source')
  await page.getByTestId('stream-source-camera').click()
  await selectOption(page.getByTestId('camera-video-device'), FAKE_CAMERA.id)
  await expect
    .poll(async () => (await api.get('/api/livestream/source/config')).json())
    .toMatchObject({
      data: {
        camera: {
          videoDevice: FAKE_CAMERA.id,
          videoDeviceName: FAKE_CAMERA.name,
        },
      },
    })

  obs.addInput({
    inputName: 'Pulpit',
    inputKind: 'v4l2_input',
    inputSettings: { device_id: FAKE_CAMERA.id },
    muted: false,
  })
  await api.put('/api/livestream/obs/config', {
    data: { host: '127.0.0.1', port: obs.port, password: '' },
  })
  const connected = await api.post('/api/livestream/obs/connect')
  expect(connected.ok(), await connected.text()).toBe(true)
  devices.set({ camera: 'busy' })

  const card = page.getByTestId('stream-start-error')
  for (const [language, words] of [
    ['en', 'OBS is using the camera “Cam Link 4K”. Close OBS'],
    ['ro', 'OBS folosește camera „Cam Link 4K”. Închide OBS'],
  ] as const) {
    await setAppLanguage(page, language)
    await page.goto('/livestream')
    await page
      .getByRole('button', {
        name: /^(Start livestream|Pornește transmisiunea)/,
      })
      .click()
    await expect(card).toContainText(words, { timeout: 60_000 })
    await expect(page.locator('body')).not.toContainText(FFMPEG_WORDS)
  }
  expect(server.log).toContain('VIDIOC_STREAMON')

  // To the settings from the card; another source there leaves no old error.
  await card.getByRole('button', { name: /setările sursei/ }).click()
  await page.getByTestId('stream-source-obs-direct').click()
  await expect.poll(async () => (await engine()).error).toBeNull()
  await page.goBack()
  await expect(
    page.getByRole('button', { name: /^Pornește transmisiunea/ }),
  ).toBeVisible()
  await expect(card).toHaveCount(0)
})

test('each reason is told apart, for the camera and for the microphone', async () => {
  const camera = {
    kind: 'capture',
    device: 'camera',
    name: FAKE_CAMERA.name,
    usedBy: null,
  }
  const microphone = {
    ...camera,
    device: 'microphone',
    name: FAKE_MICROPHONE.name,
  }
  await saveCamera({
    videoDevice: FAKE_CAMERA.id,
    videoDeviceName: FAKE_CAMERA.name,
    audioDevice: FAKE_MICROPHONE.id,
    audioDeviceName: FAKE_MICROPHONE.name,
  })
  for (const [state, reason] of [
    ['denied', 'denied'],
    ['gone', 'missing'],
    ['broken', 'failed'],
    ['silent', 'silent'],
  ] as const) {
    devices.set({ camera: state, microphone: 'free' })
    expect(await problemOfStart()).toEqual({ ...camera, reason })
    devices.set({ camera: 'free', microphone: state })
    expect(await problemOfStart()).toEqual({ ...microphone, reason })
  }

  // Never picked, and none there.
  await saveCamera({ videoDevice: null, audioDevice: 'none' })
  devices.set({ camera: 'gone' })
  expect(await problemOfStart()).toEqual({
    ...camera,
    reason: 'none',
    name: null,
  })
})

test('a free camera without the size asked for starts, even with a slow microphone; pulled out, the page says so', async () => {
  devices.set({ camera: 'own-size', microphone: 'slow' })
  await saveCamera({
    videoDevice: FAKE_CAMERA.id,
    videoDeviceName: FAKE_CAMERA.name,
    audioDevice: FAKE_MICROPHONE.id,
    audioDeviceName: FAKE_MICROPHONE.name,
  })
  const started = await start()
  expect(started.ok(), await started.text()).toBe(true)
  expect(await engine()).toMatchObject({ running: true, receiving: true })
  devices.set({ microphone: 'free' })

  // Started again while it runs (a MIDI button pressed twice): it goes on.
  expect((await start()).status()).toBe(409)
  expect(await engine()).toMatchObject({ running: true, receiving: true })

  devices.set({ camera: 'gone' })
  devices.endCapture()
  // It tries again for half a minute before it gives up.
  await expect
    .poll(async () => (await engine()).problem, { timeout: 90_000 })
    .toMatchObject({ reason: 'missing', name: FAKE_CAMERA.name })
  await setAppLanguage(page, 'en')
  await page.goto('/livestream')
  await expect(page.getByTestId('stream-source-status')).toContainText(
    'Stopped. The camera “Cam Link 4K” is not connected.',
  )
  await expect(page.locator('body')).not.toContainText(FFMPEG_WORDS)

  // The settings still name it, and picking another setting ends the error.
  await page.goto('/settings/livestream/source')
  await expect(page.getByTestId('camera-video-device')).toContainText(
    'Cam Link 4K (not connected)',
  )
  await saveCamera({ fps: 25 })
  expect(await engine()).toMatchObject({ error: null, problem: null })
})
