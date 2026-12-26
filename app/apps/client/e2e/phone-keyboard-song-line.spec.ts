import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * The first line of a new song stays in sight above a phone's keyboard while
 * it is typed (T-394): the text field is taller than the room the keyboard
 * leaves, and the page scrolled to its bottom, the typed line under the header.
 */

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})

/** An iPhone's, with its suggestions and the bar above it. */
const KEYBOARD_PX = 396

/** Opens the keyboard as Safari tells of it, and waits for the page to follow. */
async function openKeyboard(page: Page) {
  await page.evaluate(async (covered) => {
    const viewport = window.visualViewport!
    Object.defineProperty(viewport, 'height', {
      configurable: true,
      get: () => window.innerHeight - covered,
    })
    viewport.dispatchEvent(new Event('resize'))
    await new Promise((done) =>
      requestAnimationFrame(() => requestAnimationFrame(done)),
    )
  }, KEYBOARD_PX)
}

test('the first line of a new song stays in sight above the keyboard', async ({
  page,
}) => {
  await setAppLanguage(page, 'ro')
  await page.goto('/songs/new/edit')
  const text = page.getByTestId('song-text-input')
  await text.tap()
  await openKeyboard(page)
  await text.pressSequentially('Mare')
  // The keyboard's suggestions make it taller once more.
  await openKeyboard(page)
  const line = page.locator('[data-caret]')
  await expect(line).toHaveText('Mare')
  // In sight: what shows in its middle is the text, not the header over it.
  expect(
    await line.evaluate((el) => {
      const { left, top, height } = el.getBoundingClientRect()
      const shown = document.elementFromPoint(left + 5, top + height / 2)
      return shown?.getAttribute('data-testid')
    }),
  ).toBe('song-text-input')
})
