import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { startWithCollapsedSidebar } from './helpers/collapsed-sidebar'

/**
 * Every button says what it does: one tooltip (src/ui/tooltip), the same on
 * every page, for the mouse and for the keyboard, never on touch.
 */

const PAGES = [
  '/songs',
  '/bible',
  '/schedules',
  '/music',
  '/gallery',
  '/present',
  '/livestream',
  '/livestream-videos',
  '/mixing',
  '/settings/users',
  '/settings/sidebar',
  '/settings/screens',
]

const tooltip = (page: Page) => page.getByRole('tooltip')

/** Opens a page and waits until it stopped adding buttons. */
async function open(page: Page, path: string) {
  await page.goto(path)
  await expect(page.getByTestId('main-sidebar')).toBeAttached({
    timeout: 15000,
  })
  let count = -1
  await expect
    .poll(
      async () => {
        const before = count
        count = await page.getByRole('button').count()
        return count > 0 && count === before
      },
      { intervals: [400] },
    )
    .toBe(true)
}

async function expectInsideWindow(page: Page) {
  const box = await tooltip(page).boundingBox()
  const window = page.viewportSize()
  if (!box || !window) throw new Error('no tooltip')
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.y).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(window.width)
  expect(box.y + box.height).toBeLessThanOrEqual(window.height)
}

test('every button without words on the main pages says what it does when pointed at', async ({
  page,
}) => {
  test.setTimeout(180_000)
  for (const path of PAGES) {
    await test.step(path, async () => {
      await open(page, path)
      const { nameless, browserTooltips } = await page.evaluate(() => {
        const wordless = [
          ...document.querySelectorAll<HTMLElement>(
            '#app :is(button, a[href], [role="button"]):not([role="switch"], [role="checkbox"])',
          ),
        ].filter(
          (el) =>
            el.checkVisibility({ visibilityProperty: true }) &&
            !/\p{L}{2}|\p{N}/u.test(el.innerText),
        )
        return {
          nameless: wordless
            .filter(
              (el) =>
                !el.ariaLabel &&
                !el.dataset.tooltip &&
                !el.getAttribute('aria-labelledby'),
            )
            .map((el) => el.outerHTML.slice(0, 200)),
          browserTooltips: [
            ...document.querySelectorAll('#app [title]:not(iframe)'),
          ].map((el) => el.outerHTML.slice(0, 200)),
        }
      })
      expect(nameless).toEqual([])
      expect(browserTooltips).toEqual([])
    })
  }
})

for (const [lang, name] of [
  ['en', 'Options'],
  ['ro', 'Opțiuni'],
] as const) {
  test(`pointing at an icon button shows its name (${lang})`, async ({
    page,
  }) => {
    await setAppLanguage(page, lang)
    await open(page, '/settings/users')
    const button = page.getByTestId('user-menu').first()
    await button.hover()
    await expect(tooltip(page)).toHaveText(name)
    await expectInsideWindow(page)
    // Away from it, and once its menu is open, it is gone.
    await page.mouse.move(5, 5)
    await expect(tooltip(page)).toHaveCount(0)
    await button.click()
    await expect(button).toHaveAttribute('aria-expanded', 'true')
    await expect(tooltip(page)).toHaveCount(0)
  })
}

test('reached with the keyboard, a button shows its tooltip, which Escape hides', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await open(page, '/settings/users')
  // The code's button stands just before the menu's.
  const button = page.getByTestId('user-menu').first()
  await button.focus()
  await expect(tooltip(page)).toHaveCount(0)
  await page.keyboard.press('Shift+Tab')
  await expect(tooltip(page)).toHaveText('Show QR code')
  await page.keyboard.press('Tab')
  await expect(tooltip(page)).toHaveText('Options')
  await expect(button).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(tooltip(page)).toHaveCount(0)
})

test('a button with words has no tooltip that repeats them; a disabled one still says what it does', async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await open(page, '/bible')
  const collapse = page.getByRole('button', { name: 'Collapse sidebar' })
  await expect(collapse).toContainText('Collapse')
  const next = page.locator('[data-tooltip="Next verse"]')
  await expect(next).toBeDisabled()
  await next.hover({ force: true })
  await expect(tooltip(page)).toHaveText('Next verse')
  // Moving on from one tooltip, the next would show at once.
  await collapse.hover()
  await expect(tooltip(page)).toHaveCount(0)
  // Nothing may show later either: longer than the 350 ms a tooltip waits.
  await page.waitForTimeout(600)
  await expect(tooltip(page)).toHaveCount(0)
})

test("the collapsed sidebar's icons say their page, beside them", async ({
  page,
}) => {
  await setAppLanguage(page, 'en')
  await startWithCollapsedSidebar(page)
  await open(page, '/songs')
  const bible = page.getByTestId('main-sidebar').locator('a[href="/bible"]')
  await bible.hover()
  await expect(tooltip(page)).toHaveText('Bible')
  const [icon, bubble] = [
    await bible.boundingBox(),
    await tooltip(page).boundingBox(),
  ]
  if (!icon || !bubble) throw new Error('nothing drawn')
  expect(bubble.x).toBeGreaterThanOrEqual(icon.x + icon.width)
  await expectInsideWindow(page)
})

test('in a dialog the tooltip shows above it', async ({ page }) => {
  await setAppLanguage(page, 'en')
  await open(page, '/settings/sidebar')
  await page.getByRole('button', { name: 'Open settings' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Visible in sidebar' }).hover()
  await expect(tooltip(page)).toHaveText('Visible in sidebar')
  await expectInsideWindow(page)
  const isOnTop = await tooltip(page).evaluate((bubble) => {
    bubble.style.pointerEvents = 'auto'
    const { x, y, width, height } = bubble.getBoundingClientRect()
    return bubble.contains(
      document.elementFromPoint(x + width / 2, y + height / 2),
    )
  })
  expect(isOnTop).toBe(true)
})

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true })

  test('a finger held on a button shows no tooltip', async ({ page }) => {
    await setAppLanguage(page, 'en')
    await open(page, '/settings/sidebar')
    // No menu opens on it, which would keep its tooltip away by itself.
    const handle = page.getByRole('button', { name: 'Drag to reorder' }).first()
    const box = await handle.boundingBox()
    if (!box) throw new Error('no handle')
    const finger = await page.context().newCDPSession(page)
    await finger.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
    })
    // Longer than a mouse has to rest for one.
    await page.waitForTimeout(700)
    await expect(tooltip(page)).toHaveCount(0)
    await finger.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
  })
})
