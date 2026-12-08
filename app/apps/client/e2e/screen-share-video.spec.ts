import { expect, test } from '@playwright/test'

import {
  readCanvasCenter,
  readCenterPixel,
  sharerControls,
  startShare,
  startSharer,
  stopShare,
} from './helpers/screenShare'

/**
 * The desktop app streams the share as H.264 over one websocket
 * (/api/screen-share/ingest), which the server relays untouched to every
 * browser screen (/api/screen-share/stream), decoded there with WebCodecs.
 * Here a page plays the desktop app's part: it encodes a coloured canvas
 * with the browser's own H.264 encoder and sends the same messages
 * (stream/messages.rs): 1 config (avcC), 2 video, 3 JPEG.
 */

test.afterEach(async ({ request }) => {
  await stopShare(request).catch(() => undefined)
})

test('the ingest socket takes only the running share token', async ({
  page,
  request,
}) => {
  await page.goto('/')
  const refused = (path: string) =>
    page.evaluate(
      (path) =>
        new Promise<boolean>((resolve) => {
          const socket = new WebSocket(
            `${location.origin.replace(/^http/, 'ws')}${path}`,
          )
          socket.onopen = () => {
            socket.close()
            resolve(false)
          }
          socket.onerror = () => resolve(true)
        }),
      path,
    )
  expect(await refused('/api/screen-share/ingest?token=nope')).toBe(true)
  const token = await startShare(request)
  expect(await refused('/api/screen-share/ingest?token=wrong')).toBe(true)
  expect(await refused(`/api/screen-share/ingest?token=${token}`)).toBe(false)
})

test("the desktop app's stream socket puts the share on the screens before any frame", async ({
  page,
  request,
}) => {
  const shown = async () =>
    (await (await request.get('/api/presentation/state')).json()).data
      ?.temporaryContent?.type ?? null
  await page.goto('/')
  const token = await startShare(request)
  expect(await shown()).not.toBe('screen_share')
  // The desktop app sends nothing until a screen watches, and no screen
  // watches a share that isn't on it: the open socket is the signal.
  await page.evaluate(async (token) => {
    const socket = new WebSocket(
      `${location.origin.replace(/^http/, 'ws')}/api/screen-share/ingest?token=${token}`,
    )
    await new Promise((resolve, reject) => {
      socket.onopen = resolve
      socket.onerror = reject
    })
    Object.assign(window, { __ingest: socket })
  }, token)
  await expect.poll(shown, { timeout: 10_000 }).toBe('screen_share')
  await page.evaluate(() =>
    (window as unknown as { __ingest: WebSocket }).__ingest.close(),
  )
})

test('a browser screen decodes the H.264 stream with WebCodecs', async ({
  page,
  browser,
  request,
}) => {
  await page.goto('/')
  const supported = await page.evaluate(
    async () =>
      'VideoEncoder' in window &&
      (
        await VideoEncoder.isConfigSupported({
          codec: 'avc1.42001f',
          width: 640,
          height: 360,
        })
      ).supported === true,
  )
  test.skip(!supported, 'this browser build has no H.264 encoder')

  const created = await request.post('/api/screens', {
    data: { name: `E2E Share Video ${Date.now()}`, type: 'primary' },
  })
  const screenId = (await created.json()).data.id as number
  const projection = await browser.newPage({
    viewport: { width: 800, height: 450 },
  })
  try {
    const token = await startShare(request)
    await startSharer(page, token, '#10c010')

    await projection.goto(`/screen/${screenId}`)
    const view = projection.getByTestId('screen-share-view')
    await expect(view.locator('[data-renderer="video"]')).toBeVisible({
      timeout: 15_000,
    })
    await expect
      .poll(() => readCanvasCenter(projection), { timeout: 15_000 })
      .toEqual(expect.objectContaining({ isGreen: true }))

    // The sharer learns who watches (the projection, and the operator page's
    // own preview) and the largest size shown, to encode no bigger; the
    // MJPEG stream a screen opened before the H.264 arrived is let go.
    const lastViewers = async () =>
      (await sharerControls(page)).filter((c) => c.type === 'viewers').at(-1)
    await expect
      .poll(lastViewers, { timeout: 10_000 })
      .toEqual(expect.objectContaining({ mjpeg: 0, maxWidth: 800 }))
    expect((await lastViewers())?.video).toBeGreaterThanOrEqual(1)

    await stopShare(request)
    await expect(view).toBeHidden({ timeout: 10_000 })
  } finally {
    await page.evaluate(() =>
      (
        window as unknown as { __sharer?: { stop: () => void } }
      ).__sharer?.stop(),
    )
    await request.delete(`/api/screens/${screenId}`)
    await projection.close()
  }
})

test('JPEG frames from the ingest socket reach the MJPEG screens', async ({
  page,
  request,
}) => {
  await page.goto('/')
  const token = await startShare(request)
  const result = await page.evaluate(async (token) => {
    const socket = new WebSocket(
      `${location.origin.replace(/^http/, 'ws')}/api/screen-share/ingest?token=${token}`,
    )
    const controls: Array<{ type: string; mjpeg?: number }> = []
    socket.onmessage = (event) => controls.push(JSON.parse(event.data))
    await new Promise((resolve) => {
      socket.onopen = resolve
    })
    const stream = await fetch('/api/screen-share/stream.mjpg')
    const reader = stream.body?.getReader()
    // The sharer is told an MJPEG screen watches, then sends it a JPEG.
    for (let i = 0; i < 50 && !controls.some((c) => c.mjpeg === 1); i++) {
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    socket.send(new Uint8Array([3, 0xff, 0xd8, 0xff, 0xd9]))
    let text = ''
    // The 4-byte JPEG, then the next part's headers (sent with each frame).
    const jpegText = '\xff\xd8\xff\xd9'
    while (reader && !text.includes(`${jpegText}\r\n--`)) {
      const { value, done } = await reader.read()
      if (done) break
      text += new TextDecoder('latin1').decode(value)
    }
    await reader?.cancel()
    socket.close()
    return {
      toldOfMjpeg: controls.some((c) => c.type === 'viewers' && c.mjpeg === 1),
      gotFrame: text.includes('Content-Type: image/jpeg'),
    }
  }, token)
  expect(result).toEqual({ toldOfMjpeg: true, gotFrame: true })
})

for (const sharer of [
  {
    title: 'a sharer without H.264 (Linux) streams JPEG',
    query: '&video=0',
    failsLater: false,
  },
  {
    title: 'a sharer whose H.264 encoder fails goes on with JPEG',
    query: '',
    failsLater: true,
  },
]) {
  test(`${sharer.title}, and the screens show it as MJPEG`, async ({
    page,
    browser,
    request,
  }) => {
    await page.goto('/')
    const created = await request.post('/api/screens', {
      data: { name: `E2E Share JPEG ${Date.now()}`, type: 'primary' },
    })
    const screenId = (await created.json()).data.id as number
    const projection = await browser.newPage({
      viewport: { width: 800, height: 450 },
    })
    try {
      const token = await startShare(request)
      // The desktop app without H.264 (video=0 up front, or the "no video"
      // message once its encoder fails), sending a red JPEG five times a second.
      await page.evaluate(
        async ({ token, query }) => {
          const socket = new WebSocket(
            `${location.origin.replace(/^http/, 'ws')}/api/screen-share/ingest?token=${token}${query}`,
          )
          await new Promise((resolve, reject) => {
            socket.onopen = resolve
            socket.onerror = reject
          })
          const canvas = document.createElement('canvas')
          canvas.width = 640
          canvas.height = 360
          const context = canvas.getContext('2d')
          if (!context) throw new Error('no 2d context')
          context.fillStyle = '#e01010'
          context.fillRect(0, 0, 640, 360)
          const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', 0.9),
          )
          if (!blob) throw new Error('JPEG encode failed')
          const jpeg = new Uint8Array(await blob.arrayBuffer())
          const message = new Uint8Array(1 + jpeg.length)
          message[0] = 3
          message.set(jpeg, 1)
          const timer = setInterval(() => socket.send(message), 200)
          Object.assign(window, {
            __sharer: {
              stop: () => clearInterval(timer),
              noVideo: () => socket.send(new Uint8Array([4])),
            },
          })
        },
        { token, query: sharer.query },
      )

      await projection.goto(`/screen/${screenId}`)
      const view = projection.getByTestId('screen-share-view')
      if (sharer.failsLater) {
        // Loading H.264 behind the screen's content, which never comes.
        await expect(view.locator('[data-renderer="video"]')).toBeAttached({
          timeout: 15_000,
        })
        await expect(view).toBeHidden()
        await page.evaluate(() =>
          (
            window as unknown as { __sharer: { noVideo: () => void } }
          ).__sharer.noVideo(),
        )
      }
      // Told no H.264 comes, the screen shows the MJPEG stream instead.
      const stream = view.locator('[data-renderer="stream"] img')
      await expect(stream).toBeVisible({ timeout: 15_000 })
      await expect
        .poll(() => readCenterPixel(stream), { timeout: 15_000 })
        .toEqual(expect.objectContaining({ isRed: true }))
    } finally {
      await page.evaluate(() =>
        (
          window as unknown as { __sharer?: { stop: () => void } }
        ).__sharer?.stop(),
      )
      await request.delete(`/api/screens/${screenId}`)
      await projection.close()
    }
  })
}
