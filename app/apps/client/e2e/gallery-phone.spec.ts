import { createHash } from 'node:crypto'
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import {
  type BackgroundMedia,
  deleteUploadedMedia,
  label,
  MEDIA_API,
  uploadMedia,
} from './helpers/background-media'
import { lanBaseUrl } from './helpers/lan-address'
import { largePhoto, largeVideo } from './helpers/large-media'
import { ANDROID_UA, openPhoneApp } from './helpers/paired-phone'
import { setRemoteAccess } from './helpers/set-remote-access'
import { startSignalingRelay } from './helpers/signaling-relay'

/**
 * The gallery in the phone app (T-399), away from the church (through the
 * WebRTC tunnel) and on its Wi-Fi: thumbnails are the church PC's small
 * stills, a video opens and plays, Show puts it on the screens at once and
 * says so, and what can't work says why. A phone in the gallery never keeps
 * the church PC from answering: it used to send the phone every photo and
 * video whole, all at once, just for their thumbnails.
 */

// Chromium hides its host addresses behind mDNS names the computer's WebRTC
// peer can't resolve; a real phone away from the church connects by its
// public (STUN) address instead.
test.use({
  launchOptions: {
    args: [
      '--disable-features=WebRtcHideLocalIpsWithMdns',
      '--host-resolver-rules=MAP church-hub-lan.test 127.0.0.1',
    ],
  },
})

/** The computer's address on the church Wi-Fi, out of reach from here. */
const UNREACHABLE_COMPUTER = 'http://127.0.0.1:9'
/**
 * The church PC answers its own app within this while a phone downloads:
 * under 0.3 s as a rule, more on a busy test machine; it was over 12 s.
 */
const PC_ANSWERS_MS = 4000
/** Over what one tunneled answer once held (64 MiB). */
const LARGE_VIDEO_MIB = 70

const PRESENTER = [
  'songs.view',
  'displays.view',
  'control_room.view',
  'control_room.control',
]

let stopRelay: () => Promise<void>
let video: BackgroundMedia
const userIds: number[] = []

async function addPhone(
  request: APIRequestContext,
  permissions: string[] = PRESENTER,
) {
  const created = await request.post('/api/users', {
    data: { name: `Gallery phone ${Date.now()}`, permissions },
  })
  const { data } = await created.json()
  userIds.push(data.user.id)
  return data.token as string
}

/** The phone app in the gallery, away from the church or on its Wi-Fi. */
async function openGalleryOnPhone(
  browser: Browser,
  request: APIRequestContext,
  {
    computer,
    permissions,
    userAgent,
  }: { computer: string; permissions?: string[]; userAgent?: string },
) {
  const room = await setRemoteAccess(request, true)
  const { phone, app } = await openPhoneApp(browser, {
    pairing: {
      token: await addPhone(request, permissions),
      pairing: { relay: room.relay, room: room.secret },
      computer,
    },
    userAgent,
  })
  await app.goto('/gallery')
  await expect(app.getByTestId('gallery-item').first()).toBeVisible({
    timeout: 30_000,
  })
  return { phone, app }
}

const card = (app: Page, id: string) =>
  app.locator(`[data-testid="gallery-item"][data-media-id="${id}"]`)

async function expectPlaying(element: Locator, timeout: number) {
  await expect
    .poll(() => element.evaluate((v: HTMLVideoElement) => v.currentTime), {
      timeout,
    })
    .toBeGreaterThan(0)
}

/** The bytes the player was given. */
const playedSha256 = (video: Locator) =>
  video.evaluate(async (v: HTMLVideoElement) => {
    const bytes = await (await fetch(v.currentSrc)).arrayBuffer()
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('')
  })

async function liveMediaId(request: APIRequestContext) {
  const { data } = await (await request.get('/api/presentation/state')).json()
  return data.isHidden ? null : (data.temporaryContent?.data.mediaId ?? null)
}

/** The longest the church PC takes to answer its own app until `stop()`. */
function watchPcAnswers(request: APIRequestContext) {
  let slowest = 0
  let watching = true
  const watched = (async () => {
    while (watching) {
      const start = performance.now()
      await request.get('/api/presentation/state')
      slowest = Math.max(slowest, performance.now() - start)
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  })()
  return async () => {
    watching = false
    await watched
    return slowest
  }
}

test.describe('The gallery on a phone', () => {
  test.beforeAll(async ({ request }) => {
    stopRelay = await startSignalingRelay()
    video = await uploadMedia(
      request,
      largeVideo(LARGE_VIDEO_MIB),
      'video/webm',
      'worship.webm',
    )
    for (let i = 0; i < 8; i++) {
      await uploadMedia(request, largePhoto(10), 'image/jpeg', `photo-${i}.jpg`)
    }
  })
  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
  })
  test.afterAll(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await deleteUploadedMedia(request)
    for (const id of userIds) await request.delete(`/api/users/${id}`)
    await setRemoteAccess(request, false)
    await stopRelay()
  })

  test('away from the church: every thumbnail is a small still, Show reaches the screens at once and says so, a large video plays, and the church PC keeps answering', async ({
    browser,
    page,
    request,
  }) => {
    test.setTimeout(120_000)
    const { data: screens } = await (await request.get('/api/screens')).json()
    await page.goto(`/screen/${screens[0].id}`)
    const stopWatching = watchPcAnswers(request)
    const { phone, app } = await openGalleryOnPhone(browser, request, {
      computer: UNREACHABLE_COMPUTER,
    })

    // Show, while the thumbnails still load.
    const show = card(app, video.id).getByTestId('gallery-item-present')
    await show.click()
    await expect(show).toHaveAttribute('data-state', 'live', { timeout: 3000 })
    await expect(show).toHaveAccessibleName(label('gallery', 'item.onScreen'))
    expect(await liveMediaId(request)).toBe(video.id)
    await expectPlaying(page.getByTestId('screen-video'), 5000)

    const stills = app.getByTestId('background-media-still')
    await expect(stills.first()).toHaveAttribute('data-ready', 'true')
    const widest = await stills.evaluateAll((images) =>
      Math.max(...images.map((i) => (i as HTMLImageElement).naturalWidth)),
    )
    expect(widest).toBeLessThanOrEqual(640)

    // Opened on the phone: it comes over, larger than one answer once held,
    // says how far it is, and plays with its controls.
    await card(app, video.id).getByRole('button').first().click()
    const preview = app.getByTestId('gallery-preview-modal')
    await expect(preview.getByTestId('gallery-preview-loading')).toContainText(
      /\d+%/,
      { timeout: 15_000 },
    )
    const player = preview.locator('video')
    await expectPlaying(player, 60_000)
    await expect(player).toHaveAttribute('controls', '')

    expect(await stopWatching()).toBeLessThan(PC_ANSWERS_MS)

    // Stop in the phone's bottom bar; the bar then has no Show, as it can't
    // say of what (CH-393). The same video goes back on from the gallery.
    await app.getByTestId('gallery-preview-close').click()
    await app.getByTestId('mobile-live-strip-hide').click()
    await expect.poll(() => liveMediaId(request)).toBeNull()
    await app.goto('/present')
    await expect(
      app.getByTestId('control-room-phone-live-thumbnail'),
    ).toBeVisible()
    await expect(app.getByTestId('control-room-phone-hide')).toHaveCount(0)
    await expect(app.getByTestId('control-room-phone-project')).toHaveCount(0)
    await app.goto('/gallery')
    await show.click()
    await expect.poll(() => liveMediaId(request)).toBe(video.id)
    await app.goto('/present')
    await expect(app.getByTestId('control-room-phone-hide')).toBeVisible()
    await phone.close()
  })

  test('closing a video stops its download', async ({ browser, request }) => {
    test.setTimeout(60_000)
    const { phone, app } = await openGalleryOnPhone(browser, request, {
      computer: UNREACHABLE_COMPUTER,
    })
    await card(app, video.id).getByRole('button').first().click()
    const loading = app.getByTestId('gallery-preview-loading')
    await expect(loading).toContainText(/\d+%/, { timeout: 15_000 })
    await app.getByTestId('gallery-preview-close').click()
    await expect(app.getByTestId('gallery-preview-modal')).toBeHidden()
    // The rest of the app still goes through the same connection.
    const answered = await app.evaluate(async (computer) => {
      const start = performance.now()
      await fetch(`${computer}/api/presentation/state`)
      return performance.now() - start
    }, UNREACHABLE_COMPUTER)
    expect(answered).toBeLessThan(PC_ANSWERS_MS)
    await phone.close()
  })

  for (const [name, userAgent] of [
    ['iPhone', undefined],
    ['Android', ANDROID_UA],
  ] as const) {
    test(`on the church Wi-Fi, ${name}: the thumbnails show, a video plays, and Show in the preview puts it on the screens`, async ({
      browser,
      request,
    }) => {
      test.setTimeout(60_000)
      const { phone, app } = await openGalleryOnPhone(browser, request, {
        computer: lanBaseUrl(),
        userAgent,
      })
      const errors: string[] = []
      app.on('pageerror', (error) => errors.push(String(error)))
      let parts = 0
      app.on('request', (sent) => {
        if (sent.url().endsWith(`/${video.id}`) && sent.headers().range) parts++
      })
      // Thumbnails are drawn once in view.
      await card(app, video.id).scrollIntoViewIfNeeded()
      await expect(
        card(app, video.id).getByTestId('background-media-still'),
      ).toHaveAttribute('data-ready', 'true', { timeout: 15_000 })
      await card(app, video.id).getByRole('button').first().click()
      const preview = app.getByTestId('gallery-preview-modal')
      await expectPlaying(preview.locator('video'), 30_000)
      // Whole and in order, however it was read.
      expect(await playedSha256(preview.locator('video'))).toBe(
        createHash('sha256').update(largeVideo(LARGE_VIDEO_MIB)).digest('hex'),
      )
      // Tauri gives an Android page one small piece at a time.
      expect(parts > 1).toBe(name === 'Android')
      const show = preview.getByTestId('gallery-preview-present')
      await show.click()
      await expect(show).toHaveText(label('gallery', 'preview.onScreen'))
      expect(await liveMediaId(request)).toBe(video.id)

      // Closed, it lets go of a download that is over without an error.
      await app.getByTestId('gallery-preview-close').click()
      await expect(preview).toBeHidden()
      expect(errors.filter((e) => /resource id/.test(e))).toEqual([])
      await phone.close()
    })
  }

  test('what can’t work says why: one the phone can’t play, the church PC not answering, a file gone from it, an account that may not present', async ({
    browser,
    request,
  }) => {
    test.setTimeout(60_000)
    const { phone, app } = await openGalleryOnPhone(browser, request, {
      computer: lanBaseUrl(),
    })
    const gone = await uploadMedia(
      request,
      largeVideo(1),
      'video/webm',
      'gone.webm',
    )
    // Nothing a player can read behind a WebM's first bytes.
    const broken = await uploadMedia(
      request,
      Buffer.concat([
        Buffer.from([0x1a, 0x45, 0xdf, 0xa3]),
        Buffer.alloc(4096, 7),
      ]),
      'video/webm',
      'broken.webm',
    )
    await app.reload()
    await expect(card(app, gone.id)).toBeVisible({ timeout: 15_000 })
    await expect(
      card(app, broken.id).getByTestId('media-unavailable'),
    ).toHaveAttribute('data-problem', 'broken')
    await card(app, broken.id).getByRole('button').first().click()
    const preview = app.getByTestId('gallery-preview-modal')
    await expect(
      preview.getByText(
        label('presentation', 'screens.background.unavailable.why.unsupported'),
      ),
    ).toBeVisible()
    await app.getByTestId('gallery-preview-close').click()

    const show = card(app, gone.id).getByTestId('gallery-item-present')
    await app.route('**/api/presentation/temporary-video', (route) =>
      route.abort(),
    )
    await show.click()
    await expect(
      app.getByText(label('presentation', 'screensProblem.offline')),
    ).toBeVisible()
    await app.unroute('**/api/presentation/temporary-video')
    const offline = app.getByText(
      label('presentation', 'screensProblem.offline'),
    )
    await offline.locator('..').getByRole('button').click()
    await expect(offline).toBeHidden()

    // The bottom bar's buttons say why as well.
    await card(app, video.id).getByTestId('gallery-item-present').click()
    await app.route('**/api/presentation/clear', (route) => route.abort())
    await app.getByTestId('mobile-live-strip-hide').click()
    await expect(offline).toBeVisible()
    await app.unroute('**/api/presentation/clear')

    await request.delete(`${MEDIA_API}/${gone.id}`)
    await show.click()
    await expect(
      app.getByText(label('presentation', 'screensProblem.missing')),
    ).toBeVisible()
    await phone.close()

    const viewer = await openGalleryOnPhone(browser, request, {
      computer: lanBaseUrl(),
      permissions: ['songs.view', 'displays.view'],
    })
    await card(viewer.app, video.id).getByRole('button').first().click()
    await expect(
      viewer.app
        .getByTestId('gallery-preview-modal')
        .getByText(label('gallery', 'preview.cantPresent')),
    ).toBeVisible()
    await viewer.phone.close()
  })
})
