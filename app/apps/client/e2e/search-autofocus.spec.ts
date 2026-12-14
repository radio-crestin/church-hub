import {
  devices,
  expect,
  type Locator,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'

/**
 * Opening Songs or Bible focuses its search where there's a keyboard (the
 * desktop app, the web app on a computer), never on a touch screen, where it
 * would pop the on-screen keyboard up. Focused there (a tap), the search
 * scrolls to the top of the page's scrolling area, just under what sticks
 * there, wholly in view.
 */

const PAGES = [
  { name: 'Songs', path: '/songs?fromSong=true', search: 'songs-search' },
  { name: 'Bible', path: '/bible', search: 'bible-search' },
] as const

/** A device's emulation without its browser (the project's Chromium runs it). */
const phoneProfile = (name: string) => {
  const { defaultBrowserType: _browser, ...emulation } = devices[name]
  return emulation
}

const PHONES = ['Pixel 7', 'iPhone 13']

async function openPage(page: Page, path: string, search: string) {
  await setAppLanguage(page, 'en')
  await page.goto(path)
  const field = page.getByTestId(search)
  await expect(field).toBeVisible()
  return field
}

/** Where the field sits against what sticks above it in the scroll area. */
function placement(field: Locator) {
  return field.evaluate((input) => {
    const area = input.closest('[data-page-scroll]') as HTMLElement
    const covers = [
      ...area.querySelectorAll<HTMLElement>('header, [data-sticky-header]'),
    ].filter((el) => getComputedStyle(el).position === 'sticky')
    const coverBottom = Math.max(
      area.getBoundingClientRect().top,
      ...covers.map((el) => el.getBoundingClientRect().bottom),
    )
    return {
      gapUnderCover: input.getBoundingClientRect().top - coverBottom,
      scrolled: area.scrollTop,
    }
  })
}

test.describe('on a computer', () => {
  test.use({ viewport: { width: 1400, height: 900 } })

  for (const { name, path, search } of PAGES) {
    test(`opening ${name} focuses its search`, async ({ page }) => {
      const field = await openPage(page, path, search)
      await expect(field).toBeFocused()
      await expect(field).toBeInViewport({ ratio: 1 })
    })
  }
})

for (const phone of PHONES) {
  test.describe(`on a ${phone}`, () => {
    test.use(phoneProfile(phone))

    for (const { name, path, search } of PAGES) {
      test(`opening ${name} leaves the keyboard down`, async ({ page }) => {
        const field = await openPage(page, path, search)
        // The page settles (its lists load) without focusing the search.
        await page.waitForLoadState('networkidle')
        await expect(field).not.toBeFocused()
      })

      test(`tapping ${name}'s search brings it to the top, in view`, async ({
        page,
      }) => {
        const field = await openPage(page, path, search)
        await page.waitForLoadState('networkidle')
        await field.tap()
        await expect(field).toBeFocused()

        // Just under the stuck header (and the pinned preview on Bible)...
        await expect
          .poll(async () => (await placement(field)).gapUnderCover)
          .toBeGreaterThanOrEqual(0)
        await expect
          .poll(async () => (await placement(field)).gapUnderCover)
          .toBeLessThanOrEqual(16)
        const { scrolled } = await placement(field)
        // ...which took scrolling the page, not the window.
        expect(scrolled).toBeGreaterThan(0)
        expect(await page.evaluate(() => window.scrollY)).toBe(0)
        await expect(field).toBeInViewport({ ratio: 1 })
      })
    }
  })
}
