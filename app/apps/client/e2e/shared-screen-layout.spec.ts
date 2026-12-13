import {
  type APIRequestContext,
  type Browser,
  type BrowserContextOptions,
  devices,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { PublicAppServer } from './helpers/public-app'
import { relayOnly } from './helpers/shared-screen-viewers'
import { startSignalingRelay } from './helpers/signaling-relay'
import { SERVER_BASE_URL, SIGNALING_RELAY_URL } from '../playwright.config'

/**
 * How a shared screen's viewer (/watch) lays the screen out. On a phone,
 * fitted to it by default: the slide over the whole window, its text as
 * large as its box allows; "As shared" shows exactly the screen, scaled to
 * fit, and the phone keeps that choice. A computer shows the screen as
 * shared. A button top right puts the viewer full screen.
 */

const publicApp = new PublicAppServer()
let stopRelay: () => Promise<void> = async () => {}

interface Screen {
  id: number
  width: number
  height: number
}

async function firstScreen(request: APIRequestContext): Promise<Screen> {
  const screens = (await (await request.get('/api/screens')).json())
    .data as Screen[]
  return screens[0]
}

async function presentSong(request: APIRequestContext, line: string) {
  const res = await request.post('/api/songs', {
    data: {
      title: `E2E Viewer Layout ${Date.now()} ${Math.random()}`,
      slides: [{ content: `<p>${line}</p>`, sortOrder: 0 }],
    },
  })
  const songId = (await res.json()).data.id as number
  await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
}

/** A link to the first screen. */
async function shareLink(request: APIRequestContext) {
  const res = await request.post('/api/shared-screens', {
    data: {
      screenId: (await firstScreen(request)).id,
      expiresInHours: 3,
      followHidden: true,
    },
  })
  expect(res.status()).toBe(201)
  return (await res.json()).data as { id: string; url: string }
}

/** A viewer page of `url`, through the relay only (relayOnly). */
async function openViewer(
  browser: Browser,
  url: string,
  options: BrowserContextOptions,
) {
  const context = await browser.newContext(options)
  await relayOnly(context)
  const page = await context.newPage()
  await page.goto(url)
  return page
}

async function stageBox(viewer: Page) {
  const box = await viewer.getByTestId('shared-screen-stage').boundingBox()
  if (!box) throw new Error('no stage')
  return box
}

const fontSize = (viewer: Page, line: string) =>
  viewer
    .getByText(line, { exact: true })
    .last()
    .evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    )

test.describe
  .serial('A shared screen viewer’s layout', () => {
    test.setTimeout(180_000)

    test.beforeAll(async () => {
      test.setTimeout(400_000)
      stopRelay = await startSignalingRelay(
        SIGNALING_RELAY_URL,
        `${SERVER_BASE_URL},${publicApp.url}`,
      )
      await publicApp.start()
    })

    test.afterAll(async ({ request }) => {
      const links = (await (await request.get('/api/shared-screens')).json())
        .data as { id: string }[]
      for (const link of links) {
        await request.delete(`/api/shared-screens/${link.id}`)
      }
      await request.post('/api/presentation/clear-temporary')
      await publicApp.stop()
      await stopRelay()
    })

    test('on a phone the slide fits the phone; "As shared" shows the screen exactly, and the phone keeps that', async ({
      request,
      browser,
    }) => {
      const line = `Fitted to the phone ${Date.now()}`
      await presentSong(request, line)
      const screen = await firstScreen(request)
      const link = await shareLink(request)
      const viewer = await openViewer(browser, link.url, devices['Pixel 5'])
      try {
        const viewport = viewer.viewportSize() as {
          width: number
          height: number
        }
        const stage = viewer.getByTestId('shared-screen-stage')
        await expect(
          viewer.getByText(line, { exact: true }).last(),
        ).toBeVisible({ timeout: 30_000 })
        await expect(stage).toHaveAttribute('data-layout', 'fit')

        // Over the whole phone, the text spanning most of its width.
        const fitted = await stageBox(viewer)
        expect(fitted.width).toBeCloseTo(viewport.width, 0)
        expect(fitted.height).toBeCloseTo(viewport.height, 0)
        const text = await viewer
          .getByText(line, { exact: true })
          .last()
          .boundingBox()
        expect(text?.width ?? 0).toBeGreaterThan(viewport.width * 0.6)
        const fittedFont = await fontSize(viewer, line)

        // A tap shows the controls; "As shared" draws the screen itself.
        await viewer.getByTestId('shared-screen-stage').tap()
        await expect(
          viewer.getByTestId('shared-screen-controls'),
        ).toHaveAttribute('data-shown', 'true')
        await viewer.getByRole('radio', { name: 'As shared' }).tap()
        await expect(stage).toHaveAttribute('data-layout', 'shared')
        const shared = await stageBox(viewer)
        expect(shared.width / shared.height).toBeCloseTo(
          screen.width / screen.height,
          2,
        )
        expect(shared.width).toBeCloseTo(viewport.width, 0)
        await expect
          .poll(() => fontSize(viewer, line))
          .toBeLessThan(fittedFont * 0.75)

        // The phone keeps the choice.
        await viewer.reload()
        await expect(
          viewer.getByText(line, { exact: true }).last(),
        ).toBeVisible({ timeout: 30_000 })
        await expect(stage).toHaveAttribute('data-layout', 'shared')
        await expect(
          viewer.getByRole('radio', { name: 'As shared' }),
        ).toHaveAttribute('aria-checked', 'true')
      } finally {
        await viewer.context().close()
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })

    test('a computer shows the screen as shared; the button top right puts the viewer full screen and back', async ({
      request,
      browser,
    }) => {
      const line = `On a computer ${Date.now()}`
      await presentSong(request, line)
      const screen = await firstScreen(request)
      const link = await shareLink(request)
      const viewer = await openViewer(browser, link.url, {
        viewport: { width: 1280, height: 800 },
      })
      try {
        await expect(
          viewer.getByText(line, { exact: true }).last(),
        ).toBeVisible({ timeout: 30_000 })
        const stage = viewer.getByTestId('shared-screen-stage')
        await expect(stage).toHaveAttribute('data-layout', 'shared')
        const box = await stageBox(viewer)
        expect(box.width / box.height).toBeCloseTo(
          screen.width / screen.height,
          2,
        )
        await expect(viewer.getByTestId('shared-screen-layout')).toHaveCount(0)

        await viewer.mouse.move(640, 400)
        const enter = viewer.getByRole('button', { name: 'Enter full screen' })
        await expect(enter).toBeVisible()
        const controls = await viewer
          .getByTestId('shared-screen-controls')
          .boundingBox()
        expect((controls?.x ?? 0) + (controls?.width ?? 0)).toBeGreaterThan(
          1280 - 40,
        )
        expect(controls?.y ?? 999).toBeLessThan(40)

        await enter.click()
        await expect
          .poll(() =>
            viewer.evaluate(() => document.fullscreenElement !== null),
          )
          .toBe(true)
        await viewer.mouse.move(600, 380)
        const exit = viewer.getByRole('button', { name: 'Exit full screen' })
        await expect(exit).toBeVisible()
        await exit.click()
        await expect
          .poll(() =>
            viewer.evaluate(() => document.fullscreenElement === null),
          )
          .toBe(true)
        await expect(enter).toBeAttached()
      } finally {
        await viewer.context().close()
        await request.delete(`/api/shared-screens/${link.id}`)
      }
    })
  })
