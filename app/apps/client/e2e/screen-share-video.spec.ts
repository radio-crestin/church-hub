import { expect, test } from '@playwright/test'

import {
  readCanvasCenter,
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
