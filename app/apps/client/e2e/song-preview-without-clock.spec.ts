import {
  type APIRequestContext,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { comparePictures, type Picture } from './helpers/compare-pictures'

/**
 * T-377, the user: «don't display the clock and live again in the songs
 * preview». A song page's preview has no clock and no "Live" label, with
 * nothing on screen, a slide only staged, or one live; the rest of its picture
 * stays the projector's, which keeps its clock, as the Control Room does.
 */

const TIME_TEXT = /^\d{1,2}:\d{2}(:\d{2})?$/
const LIVE_LABEL = /^\s*live\s*$/i
/**
 * Letters snap to whole pixels, which shows more in a preview this small than
 * in the Control Room's, compared to 0.2% in picture-preview-matches-projection.
 */
const MAX_DIFFERING = 0.01
/** Two pixels for each one laid out, so the small preview's letters are sharp. */
const PIXEL_RATIO = 2
/** The top of a slide, where its clock sits: a share of its height. */
const CLOCK_BAND = 0.15
const PROJECTOR = { width: 1280, height: 720 }

const PAGES = [
  {
    name: 'a computer',
    size: { width: 1600, height: 900 },
    panel: 'song-control-panel',
  },
  {
    name: 'a narrow window',
    size: { width: 820, height: 1180 },
    panel: 'song-phone-stage',
  },
] as const

/** The staged or live line as drawn, not the hidden copy that measures it. */
function secondLine(place: Page | Locator) {
  return place.locator('[data-line]', { hasText: 'Second line of the song' })
}

function clocks(place: Page | Locator) {
  return place.getByText(TIME_TEXT).filter({ visible: true })
}

async function mainScreenId(request: APIRequestContext): Promise<number> {
  const { data } = await (await request.get('/api/screens')).json()
  return data.find((screen: { type: string }) => screen.type === 'primary').id
}

test.use({ deviceScaleFactor: PIXEL_RATIO })

/** The part of a slide under its clock, in the picture's pixels. */
const underClock = ({ x, y, width, height }: Picture['area']) => ({
  x: x * PIXEL_RATIO,
  y: (y + height * CLOCK_BAND) * PIXEL_RATIO,
  width: width * PIXEL_RATIO,
  height: height * (1 - CLOCK_BAND) * PIXEL_RATIO,
})

test.describe('The song page previews the slide without the clock', () => {
  let songId: number

  test.beforeEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    const response = await request.post('/api/songs', {
      data: {
        title: `E2E Song without clock ${Date.now()}`,
        slides: ['First', 'Second', 'Third'].map((line) => ({
          content: `<p>${line} line of the song</p>`,
          type: 'verse',
        })),
      },
    })
    expect(response.ok()).toBe(true)
    songId = (await response.json()).data.id
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary')
    await request.delete(`/api/songs/${songId}`)
  })

  for (const { name, size, panel: panelId } of PAGES) {
    test(`on ${name}`, async ({ context, page, request }) => {
      const projection = await context.newPage()
      await projection.setViewportSize(PROJECTOR)
      await projection.goto(`/screen/${await mainScreenId(request)}`)

      await page.bringToFront()
      await page.setViewportSize(size)
      await page.goto(`/songs/${songId}`)
      // The panels under the preview take their room once they have loaded
      await page.waitForLoadState('networkidle')
      const panel = page.getByTestId(panelId)
      const preview = panel.getByTestId('live-preview')
      await expect(preview).toBeVisible({ timeout: 15000 })
      // Its place once it has taken the projector's proportions
      await expect
        .poll(async () => {
          const box = await preview.boundingBox()
          return box ? Math.abs(box.width / box.height - 16 / 9) : 1
        })
        .toBeLessThan(0.01)
      const place = await preview.boundingBox()

      const expectWordsAlone = async (state: string) => {
        await expect(clocks(projection), `${state}: projector`).toHaveCount(1)
        await expect(clocks(panel), `${state}: song page`).toHaveCount(0)
        await expect(panel.getByText(LIVE_LABEL), state).toHaveCount(0)
        expect(await preview.boundingBox(), `${state}: place`).toEqual(place)
      }
      await expectWordsAlone('nothing on screen')

      await page.getByTestId('song-mode-preview').click()
      await page.getByTestId('song-slide-1').click()
      await expect(secondLine(preview)).toBeVisible()
      await expectWordsAlone('only staged')

      await page.getByTestId('song-mode-live').click()
      await page.getByTestId('song-slide-1').click()
      await expect(secondLine(projection)).toBeVisible()
      await expect(page.getByTestId('song-slide-1')).toHaveClass(/ring-live/)
      await expect(secondLine(preview)).toBeVisible()
      await expectWordsAlone('live')

      // Under the clock's corner, the picture is the projector's own.
      await expect
        .poll(
          async () => {
            const onScreen = await projection.screenshot()
            const onPage = await page.screenshot()
            const box = await preview.boundingBox()
            if (!box) throw new Error('No preview on the page')
            const { differing } = await comparePictures(
              page,
              { png: onScreen, area: underClock({ x: 0, y: 0, ...PROJECTOR }) },
              { png: onPage, area: underClock(box) },
            )
            return differing
          },
          { timeout: 15000 },
        )
        .toBeLessThan(MAX_DIFFERING)

      await page.setViewportSize(PAGES[0].size)
      await page.goto('/present')
      await expect(clocks(page.getByTestId('live-preview'))).toHaveCount(1)
    })
  }

  test("in a phone's bottom bar", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await request.post('/api/presentation/temporary-song', { data: { songId } })

    await page.goto('/songs')
    const inList = page.getByTestId(/-live-thumbnail$/)
    await expect(inList.locator('[data-line]').first()).toBeVisible()
    await expect(clocks(inList)).toHaveCount(1)

    await page.goto(`/songs/${songId}`)
    const onSong = page.getByTestId('song-phone-live-thumbnail')
    await expect(onSong.locator('[data-line]').first()).toBeVisible()
    await expect(clocks(onSong)).toHaveCount(0)
  })
})
