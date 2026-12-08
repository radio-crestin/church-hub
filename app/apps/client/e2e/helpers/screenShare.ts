import type { APIRequestContext, Locator, Page } from '@playwright/test'

/** A 640x360 JPEG of one colour, encoded by the page's own canvas. */
export async function makeJpeg(page: Page, color: string): Promise<Buffer> {
  const base64 = await page.evaluate(async (fill) => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 360
    const context = canvas.getContext('2d')
    if (!context) throw new Error('no 2d context')
    context.fillStyle = fill
    context.fillRect(0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.9),
    )
    if (!blob) throw new Error('JPEG encode failed')
    const bytes = new Uint8Array(await blob.arrayBuffer())
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    return btoa(binary)
  }, color)
  return Buffer.from(base64, 'base64')
}

/** Starts a share as an operator does; returns its ingest token. */
export async function startShare(request: APIRequestContext): Promise<string> {
  const response = await request.post('/api/screen-share/start', { data: {} })
  if (!response.ok()) {
    throw new Error(`start failed: ${response.status()}`)
  }
  return (await response.json()).data.token as string
}

export async function stopShare(request: APIRequestContext) {
  await request.post('/api/screen-share/stop')
}

export function postFrame(
  request: APIRequestContext,
  token: string,
  jpeg: Buffer,
) {
  return request.post('/api/screen-share/frame', {
    headers: { 'Content-Type': 'image/jpeg', 'X-Screen-Share-Token': token },
    data: jpeg,
  })
}

/** Sends `jpeg` five times a second, as the desktop app's capture does. */
export function startFrameFeed(
  request: APIRequestContext,
  token: string,
  jpeg: Buffer,
) {
  let stopped = false
  const loop = async () => {
    while (!stopped) {
      await postFrame(request, token, jpeg).catch(() => undefined)
      await new Promise((resolve) => setTimeout(resolve, 200))
    }
  }
  void loop()
  return {
    stop: () => {
      stopped = true
    },
  }
}

/** The shown stream's centre pixel, read back through a canvas. */
export function readCenterPixel(image: Locator) {
  return image.evaluate((element) => {
    const img = element as HTMLImageElement
    if (!img.complete || img.naturalWidth === 0) return null
    const canvas = document.createElement('canvas')
    canvas.width = img.naturalWidth
    canvas.height = img.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(img, 0, 0)
    const [r, g, b] = context.getImageData(
      Math.floor(canvas.width / 2),
      Math.floor(canvas.height / 2),
      1,
      1,
    ).data
    return {
      r,
      g,
      b,
      isRed: r > 180 && g < 80 && b < 80,
      isGreen: g > 150 && r < 80 && b < 80,
    }
  })
}

export interface SharerControl {
  type: string
  video?: number
  mjpeg?: number
  maxWidth?: number
}

/**
 * Plays the desktop app's part from `page`: opens the ingest socket and
 * streams frames of `color` (changed with setSharerColor), encoded with the
 * browser's own H.264 encoder into the messages of stream/messages.rs
 * (1 config, 2 video), keyframes when the server asks; until stopSharer.
 */
export async function startSharer(page: Page, token: string, color: string) {
  await page.evaluate(
    async ({ token, color }) => {
      const controls: unknown[] = []
      const socket = new WebSocket(
        `${location.origin.replace(/^http/, 'ws')}/api/screen-share/ingest?token=${token}`,
      )
      socket.binaryType = 'arraybuffer'
      socket.onmessage = (event) => {
        if (typeof event.data === 'string')
          controls.push(JSON.parse(event.data))
      }
      await new Promise((resolve, reject) => {
        socket.onopen = resolve
        socket.onerror = reject
      })

      const canvas = new OffscreenCanvas(640, 360)
      const context = canvas.getContext('2d')
      if (!context) throw new Error('no 2d context')
      let wantKey = true
      const encoder = new VideoEncoder({
        output: (chunk, metadata) => {
          const description = metadata?.decoderConfig?.description
          if (description) {
            const avcc = new Uint8Array(description as ArrayBuffer)
            const config = new Uint8Array(5 + avcc.length)
            config[0] = 1
            new DataView(config.buffer).setUint16(1, 640)
            new DataView(config.buffer).setUint16(3, 360)
            config.set(avcc, 5)
            socket.send(config)
          }
          const video = new Uint8Array(10 + chunk.byteLength)
          video[0] = 2
          video[1] = chunk.type === 'key' ? 1 : 0
          new DataView(video.buffer).setBigUint64(2, BigInt(chunk.timestamp))
          chunk.copyTo(video.subarray(10))
          socket.send(video)
        },
        error: (error) => {
          throw error
        },
      })
      encoder.configure({
        codec: 'avc1.42001f',
        width: 640,
        height: 360,
        avc: { format: 'avc' },
        latencyMode: 'realtime',
      })
      let timestamp = 0
      const sharer = { color, socket, controls, stop: () => {} }
      const timer = setInterval(() => {
        // A viewer joined: the server asks for a keyframe.
        if (controls.some((c) => (c as { type: string }).type === 'keyframe')) {
          controls.splice(
            0,
            controls.length,
            ...controls.filter(
              (c) => (c as { type: string }).type !== 'keyframe',
            ),
          )
          wantKey = true
        }
        context.fillStyle = sharer.color
        context.fillRect(0, 0, 640, 360)
        const frame = new VideoFrame(canvas, { timestamp })
        timestamp += 100_000
        encoder.encode(frame, { keyFrame: wantKey })
        wantKey = false
        frame.close()
      }, 100)
      sharer.stop = () => clearInterval(timer)
      Object.assign(window, { __sharer: sharer })
    },
    { token, color },
  )
}

export function sharerControls(page: Page): Promise<SharerControl[]> {
  return page.evaluate(
    () =>
      (window as unknown as { __sharer: { controls: SharerControl[] } })
        .__sharer.controls,
  )
}

/** The share's canvas's centre pixel, read back from the page. */
export function readCanvasCenter(page: Page) {
  return page
    .getByTestId('screen-share-view')
    .locator('canvas')
    .evaluate((canvas: HTMLCanvasElement) => {
      if (canvas.width === 0) return null
      const copy = document.createElement('canvas')
      copy.width = canvas.width
      copy.height = canvas.height
      const context = copy.getContext('2d')
      if (!context) return null
      context.drawImage(canvas, 0, 0)
      const [r, g, b] = context.getImageData(
        Math.floor(copy.width / 2),
        Math.floor(copy.height / 2),
        1,
        1,
      ).data
      return {
        r,
        g,
        b,
        isGreen: g > 150 && r < 90 && b < 90,
        isBlue: b > 150 && r < 90 && g < 90,
        isRed: r > 150 && g < 90 && b < 90,
      }
    })
}

/** Changes the colour the sharer streams. */
export function setSharerColor(page: Page, color: string) {
  return page.evaluate((color) => {
    ;(window as unknown as { __sharer: { color: string } }).__sharer.color =
      color
  }, color)
}

/** Stops the sharer started on `page`, if any. */
export function stopSharer(page: Page) {
  return page.evaluate(() =>
    (window as unknown as { __sharer?: { stop: () => void } }).__sharer?.stop(),
  )
}
