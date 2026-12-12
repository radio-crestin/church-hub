import { expect, type Locator, type Page, test } from '@playwright/test'

/**
 * The app mark is Ember Arch everywhere: the sidebar logo and the start-up
 * screen's static copy are the white church window on the ember gradient, and
 * the favicon, Apple touch icon and PWA icons the server sends are the same
 * warm mark, not the old blue book.
 */

const WEB_ICONS = [
  '/favicon-16x16.png',
  '/favicon-32x32.png',
  '/apple-touch-icon.png',
  '/logo192.png',
  '/logo512.png',
]

/** The average colour of an image's visible pixels, read through a canvas in the page. */
function averageColour(page: Page, src: string) {
  return page.evaluate(async (url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (!context) throw new Error('No 2D canvas')
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    const sum = { r: 0, g: 0, b: 0, count: 0 }
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue
      sum.r += data[i]
      sum.g += data[i + 1]
      sum.b += data[i + 2]
      sum.count++
    }
    return { r: sum.r / sum.count, g: sum.g / sum.count, b: sum.b / sum.count }
  }, src)
}

const EMBER_STOPS = [
  'rgb(254, 179, 97)',
  'rgb(236, 90, 90)',
  'rgb(200, 31, 105)',
]

const stopColours = (mark: Locator) =>
  mark
    .locator('stop')
    .evaluateAll((stops) =>
      stops.map((stop) => getComputedStyle(stop).stopColor),
    )

test.describe('App icon', () => {
  test('the sidebar logo is Ember Arch on the ember gradient', async ({
    page,
  }) => {
    await page.goto('/songs')
    const mark = page.getByTestId('main-sidebar').getByTestId('app-mark')
    await expect(mark).toBeVisible({ timeout: 15000 })
    expect(await stopColours(mark)).toEqual(EMBER_STOPS)
    await expect(mark.locator('path')).toHaveAttribute('fill', 'white')
  })

  test('the start-up screen, drawn before the app loads, shows the same mark', async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto('/')
    for (const brand of [
      '#loading-shell .ls-brand svg',
      '#loading-brand svg',
    ]) {
      expect(await stopColours(page.locator(brand)), brand).toEqual(EMBER_STOPS)
    }
    await context.close()
  })

  test('the favicon, Apple touch icon and PWA icons are the warm mark', async ({
    page,
    request,
  }) => {
    const manifest = await (await request.get('/site.webmanifest')).json()
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([
      '/logo192.png',
      '/logo512.png',
    ])

    await page.goto('/songs')
    for (const icon of WEB_ICONS) {
      const { r, b } = await averageColour(page, icon)
      expect(r - b, `${icon} is warm, not the old blue`).toBeGreaterThan(60)
    }
  })
})
