import { expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { fakeDesktopShell } from './helpers/fake-desktop-shell'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * What the Linux app's web view (WebKit) gets wrong on its own, and the app
 * puts right (T-434). It runs in the config's WebKit project.
 */

test.describe('The Linux app’s web view', () => {
  test.beforeEach(async ({ page, request }) => {
    await fakeDesktopShell(page)
    await page.addInitScript(() => {
      // TEMPORARY: keepMediaVolume finds no volume to keep, and does nothing.
      const real = Object.getOwnPropertyDescriptor
      Object.getOwnPropertyDescriptor = ((it: object, name: PropertyKey) =>
        name === 'volume' ? undefined : real(it, name)) as typeof real
      Object.defineProperty(navigator, 'platform', {
        get: () => 'Linux x86_64',
      })
      Object.defineProperty(navigator, 'userAgent', {
        get: () => 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15',
      })
    })
    await setAppLanguage(page, 'en')
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('opens the mixer without laying the page out for every meter', async ({
    page,
  }) => {
    // Each layout of the whole page took a second there, once for each of the
    // seventy meters, and the window stood still for over a minute.
    await page.goto('/mixing?view=mixer')
    // Only the tests' own WebKit takes this long. In the Linux app itself the
    // panel is there 0.6 to 1.2 s after its page is opened (measured in CH-458).
    await expect(page.getByTestId('mixing-strip-ch/01')).toBeVisible({
      timeout: 20_000,
    })
    // The quickest of a few: a busy computer may stall one of them, never all.
    const oneChange = await page.evaluate(() => {
      const meter = document.querySelector<HTMLElement>(
        '[data-testid="mixing-strip-ch/01"] canvas',
      )
      if (!meter) throw new Error('no meter')
      return Math.min(
        ...[9, 10, 11, 12, 13].map((width) => {
          const from = performance.now()
          meter.style.width = `${width}px`
          void meter.offsetWidth
          return performance.now() - from
        }),
      )
    })
    expect(oneChange).toBeLessThan(400)
  })

  test('draws dropdowns and the focus ring in the app’s colours', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-strip-ch/01').getByText('Kick').click()
    const dropdown = page.locator('select').first()
    await expect(dropdown).toBeVisible({ timeout: 20_000 })
    await expect(dropdown).toHaveCSS('appearance', 'none')

    // A field the app gave no ring of its own, as a dialog or a link has none.
    const colours = await page.evaluate(() => {
      const field = document.createElement('input')
      field.style.color = 'var(--color-focus)'
      document.body.prepend(field)
      field.focus()
      const { outlineColor, outlineStyle, color } = getComputedStyle(field)
      return { outlineColor, outlineStyle, color }
    })
    expect(colours.outlineStyle).toBe('solid')
    expect(colours.outlineColor).toBe(colours.color)
  })

  test('plays the app’s own videos at their volume, whatever a web page before had', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const { set } = Object.getOwnPropertyDescriptor(
        HTMLMediaElement.prototype,
        'volume',
      ) as Required<PropertyDescriptor>
      // As its sound system does to every sound that starts.
      window.addEventListener('system-volume', () =>
        set.call(document.querySelector('#e2e-video'), 0.1),
      )
    })
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-desktop', 'linux')
    await page.evaluate(() => {
      const video = document.createElement('video')
      video.id = 'e2e-video'
      document.body.append(video)
    })
    const video = page.locator('#e2e-video')
    for (const volume of [1, 0.6]) {
      await video.evaluate((it: HTMLVideoElement, given) => {
        if (given !== 1) it.volume = given
        window.dispatchEvent(new Event('system-volume'))
      }, volume)
      await expect
        .poll(() => video.evaluate((it: HTMLVideoElement) => it.volume))
        .toBeCloseTo(volume)
    }
  })
})
