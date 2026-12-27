import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { pinShellServerPort } from './helpers/desktop-shell-port'
import {
  makeJpeg,
  postFrame,
  startFrameFeed,
  startShare,
  stopShare,
} from './helpers/screenShare'

/**
 * Screen sharing is native: the desktop app captures a screen or window in
 * Rust and sends JPEG frames to the server, which streams them to the browser
 * screens; the desktop projector windows let Rust draw them with the GPU. A
 * browser-only operator shares with getDisplayMedia into the same ingest.
 */

interface ShellCall {
  command: string
  args: Record<string, unknown>
}

const SOURCES = [
  {
    id: 'monitor:1',
    kind: 'monitor',
    name: 'Main display',
    appName: null,
    width: 1920,
    height: 1080,
  },
  {
    id: 'window:42',
    kind: 'window',
    name: 'Sermon.pptx - PowerPoint',
    appName: 'PowerPoint',
    width: 1600,
    height: 900,
  },
]

/**
 * Makes the page believe it runs in the desktop shell as window `label`; the
 * screen-capture commands answer as Rust would, `gpu` saying whether the GPU
 * can draw on the projector windows. `chosen`: a Linux desktop that asks
 * itself what to share, and whether the person chose, each time it asks.
 */
async function fakeDesktopShell(
  page: Page,
  label: string,
  { gpu = true, chosen = [] as boolean[] } = {},
) {
  await pinShellServerPort(page)
  await page.addInitScript(
    ({ label, sources, gpu, chosen }) => {
      const calls: Array<{ command: string; args: unknown }> = []
      const callbacks = new Map<number, (message: unknown) => void>()
      let thumbnails = { channel: -1, sent: 0 }
      Object.assign(window, {
        __shellCalls: calls,
        __sendThumbnail: (id: string, url: string | null) =>
          callbacks.get(thumbnails.channel)?.({
            index: thumbnails.sent++,
            message: { id, url },
          }),
        __TAURI_EVENT_PLUGIN_INTERNALS__: {
          unregisterListener: () => undefined,
        },
        __TAURI_INTERNALS__: {
          metadata: {
            currentWindow: { label },
            currentWebview: { windowLabel: label, label },
          },
          transformCallback: (callback: (message: unknown) => void) => {
            const id = callbacks.size + 1
            callbacks.set(id, callback)
            return id
          },
          unregisterCallback: (id: number) => callbacks.delete(id),
          convertFileSrc: (path: string) => path,
          invoke: async (command: string, args?: unknown) => {
            calls.push({
              command,
              args: JSON.parse(JSON.stringify(args ?? {})),
            })
            switch (command) {
              case 'get_server_config':
                return { serverPort: Number(window.location.port) }
              case 'plugin:window|get_all_windows':
                return [label]
              case 'screen_capture_sources': {
                const { onThumbnail } = args as { onThumbnail: { id: number } }
                thumbnails = { channel: onThumbnail.id, sent: 0 }
                return sources
              }
              case 'screen_capture_ask_desktop':
                return chosen.shift() ?? null
              case 'screen_share_surface_show':
                return gpu
              default:
                return null
            }
          },
        },
      })
    },
    { label, sources: SOURCES, gpu, chosen },
  )
}

async function shellCalls(page: Page, command: string): Promise<ShellCall[]> {
  const calls = await page.evaluate(
    () => (window as unknown as { __shellCalls: ShellCall[] }).__shellCalls,
  )
  return calls.filter((call) => call.command === command)
}

async function createScreen(request: APIRequestContext) {
  const created = await request.post('/api/screens', {
    data: { name: `E2E Native Share ${Date.now()}`, type: 'primary' },
  })
  return (await created.json()).data.id as number
}

test.afterEach(async ({ request }) => {
  await stopShare(request).catch(() => undefined)
})

test('the ingest takes frames and its socket only with the running share token; other content ends the share', async ({
  page,
  request,
}) => {
  await page.goto('/')
  const jpeg = await makeJpeg(page, '#10c010')
  const socketRefused = (token: string) =>
    page.evaluate(
      (token) =>
        new Promise<boolean>((resolve) => {
          const socket = new WebSocket(
            `${location.origin.replace(/^http/, 'ws')}/api/screen-share/ingest?token=${token}`,
          )
          socket.onopen = () => {
            socket.close()
            resolve(false)
          }
          socket.onerror = () => resolve(true)
        }),
      token,
    )

  expect((await postFrame(request, 'nope', jpeg)).status()).toBe(409)
  expect(await socketRefused('nope')).toBe(true)
  expect((await request.get('/api/screen-share/stream.mjpg')).status()).toBe(
    404,
  )

  const first = await startShare(request)
  expect((await postFrame(request, first, jpeg)).status()).toBe(204)
  expect((await postFrame(request, 'wrong', jpeg)).status()).toBe(403)
  expect(await socketRefused('wrong')).toBe(true)
  expect(await socketRefused(first)).toBe(false)

  // A new share replaces the old one: its token no longer works.
  const second = await startShare(request)
  expect(second).not.toBe(first)
  expect((await postFrame(request, first, jpeg)).status()).toBe(403)
  expect((await postFrame(request, second, jpeg)).status()).toBe(204)

  const state = await (await request.get('/api/presentation/state')).json()
  expect(state.data.temporaryContent.type).toBe('screen_share')

  // Other content replacing the share ends it.
  await request.post('/api/presentation/clear-temporary')
  expect((await postFrame(request, second, jpeg)).status()).toBe(409)
})

test('the desktop app captures a picked window natively, and its projector windows let the GPU draw it', async ({
  page,
  browser,
  request,
}) => {
  await fakeDesktopShell(page, 'main')
  await setAppLanguage(page, 'en')
  await page.goto('/present')
  await page.getByRole('button', { name: 'Project my screen' }).click()

  const picker = page.getByRole('dialog', { name: 'Choose a screen or window' })
  await expect(picker.getByRole('heading', { name: 'Screens' })).toBeVisible()
  await expect(picker.getByRole('heading', { name: 'Windows' })).toBeVisible()
  await picker
    .getByRole('button', { name: /Sermon\.pptx - PowerPoint/ })
    .click()
  await expect(picker).toBeHidden()

  // Rust is asked to capture that window with a fresh ingest token...
  await expect
    .poll(async () => (await shellCalls(page, 'screen_capture_start')).length)
    .toBe(1)
  const [start] = await shellCalls(page, 'screen_capture_start')
  expect(start.args.sourceId).toBe('window:42')
  const token = start.args.token as string

  // ...which its frames are accepted with, and the share is on the screens.
  const feed = startFrameFeed(request, token, await makeJpeg(page, '#e01010'))
  const projection = await browser.newPage({
    viewport: { width: 1000, height: 500 },
  })
  const screenId = await createScreen(request)
  try {
    await expect(
      page.getByRole('button', { name: 'Stop projecting' }),
    ).toBeVisible()

    // A projector window lets Rust draw the share with the GPU, told exactly
    // where it sits and how it fits.
    await fakeDesktopShell(projection, `display-${screenId}`)
    await projection.goto(`/screen/${screenId}`)
    const view = projection.getByTestId('screen-share-view')
    await expect(view).toBeVisible({ timeout: 15_000 })
    const surface = view.locator('[data-renderer="gpu"]')
    await expect(surface).toBeVisible()
    const box = await surface.boundingBox()
    const shows = await shellCalls(projection, 'screen_share_surface_show')
    const last = shows.at(-1)?.args as {
      rect: { x: number; y: number; width: number; height: number }
      objectFit: string
    }
    expect(last.objectFit).toBe('contain')
    expect(Math.round(last.rect.width)).toBe(Math.round(box?.width ?? 0))
    expect(Math.round(last.rect.height)).toBe(Math.round(box?.height ?? 0))
    await expect(view.locator('img')).toHaveCount(0)

    await page.getByRole('button', { name: 'Stop projecting' }).click()
    await expect
      .poll(async () => (await shellCalls(page, 'screen_capture_stop')).length)
      .toBeGreaterThan(0)
    await expect(view).toBeHidden({ timeout: 10_000 })
    await expect
      .poll(
        async () =>
          (await shellCalls(projection, 'screen_share_surface_hide')).length,
      )
      .toBeGreaterThan(0)
    expect(
      (
        await postFrame(request, token, await makeJpeg(page, '#10c010'))
      ).status(),
    ).toBe(409)
  } finally {
    feed.stop()
    await request.delete(`/api/screens/${screenId}`)
    await projection.close()
  }
})

test('a Linux desktop that asks itself what to share is asked at once, without our own list', async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const [name, value] of [
      ['platform', 'Linux x86_64'],
      ['userAgent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15'],
    ])
      Object.defineProperty(navigator, name, { get: () => value })
  })
  await fakeDesktopShell(page, 'main', { chosen: [false, true] })
  await setAppLanguage(page, 'en')
  await page.goto('/present')
  const project = page.getByRole('button', { name: 'Project my screen' })
  const asked = () => shellCalls(page, 'screen_capture_ask_desktop')

  // The person says no to the desktop: nothing starts, and nothing is an error.
  await project.click()
  await expect.poll(async () => (await asked()).length).toBe(1)
  await expect(project).toBeEnabled()
  expect(await shellCalls(page, 'screen_capture_start')).toHaveLength(0)
  await expect(page.getByRole('alert')).toHaveCount(0)

  // They choose: the share starts with what the desktop holds for the app.
  await project.click()
  await expect
    .poll(async () =>
      (await shellCalls(page, 'screen_capture_start')).map(
        (call) => call.args.sourceId,
      ),
    )
    .toEqual(['desktop'])
  await expect(
    page.getByText(/up to 10 pictures a second/).filter({ visible: true }),
  ).toBeVisible()
  expect(await shellCalls(page, 'screen_capture_sources')).toHaveLength(0)
})
