import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  inAppPage,
  readSidebar,
  withPage,
  writeSidebar,
} from './helpers/sidebar-setting'

/**
 * Mixing is the sidebar's last page but for Settings, which is always right
 * below it (CH-422), the church's own pages before it, on a
 * new install and in a saved arrangement (CH-358); someone who moved it by
 * hand keeps its place. In Romanian it is called Mixer, and the settings
 * search still finds it as "mixaj".
 */

const OWN_PAGE = 'custom_place_1'

interface Item {
  id: string
  order: number
  group?: string
  [key: string]: unknown
}

const pagesOf = (page: Page) =>
  page
    .getByTestId('main-sidebar')
    .locator('nav section [data-testid^="sidebar-link-"]')
    .evaluateAll((links) =>
      links.map((el) => el.getAttribute('data-testid')!.slice(13)),
    )

const builtin = (id: string, more: Partial<Item> = {}) => ({
  id,
  type: 'builtin',
  builtinId: id,
  isVisible: true,
  settings: { shortcuts: [], focusSearchOnNavigate: false },
  ...more,
})

/** A saved arrangement: these pages in this order, everything else hidden or merged after. */
const arrangement = (items: ({ id: string } & Partial<Item>)[]) =>
  JSON.stringify({
    version: 2,
    items: items.map((item, order) => ({ ...item, order })),
  })

const LIBRARY = ['songs', 'bible', 'schedules', 'gallery', 'music'].map((id) =>
  builtin(id),
)
const TOOLS = ['livestream', 'song_key', 'live_translation'].map((id) =>
  builtin(id),
)

test.describe('Mixing’s place in the sidebar', () => {
  let original: string

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    original = await readSidebar(request)
  })

  test.afterEach(async ({ request }) => {
    await writeSidebar(request, original)
  })

  test('is last on a new install, and stays last when the church adds a page', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    await expect
      .poll(() => pagesOf(page).then((p) => p.slice(-2)))
      .toEqual(['mixing', 'settings'])
    await expect(
      page
        .getByTestId('main-sidebar')
        .getByRole('region', { name: 'Tools' })
        .getByTestId('sidebar-link-mixing'),
    ).toBeVisible()

    await writeSidebar(
      request,
      withPage(original, inAppPage(OWN_PAGE, 'Our page', 'https://a.example/')),
    )
    await page.reload()
    await expect
      .poll(() => pagesOf(page).then((p) => p.slice(-4)))
      .toEqual([OWN_PAGE, 'automations', 'mixing', 'settings'])
  })

  test('stays last when another page is moved by hand and the church then adds one', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    await page.getByTestId('sidebar-link-bible').click({ button: 'right' })
    await page.getByTestId('sidebar-menu-move-up').click()
    await expect
      .poll(async () => {
        const pages = await pagesOf(page)
        return pages.indexOf('songs') - pages.indexOf('bible')
      })
      .toBe(1)
    await expect.poll(() => readSidebar(request)).not.toBe(original)
    await writeSidebar(
      request,
      withPage(
        await readSidebar(request),
        inAppPage(OWN_PAGE, 'Our page', 'https://a.example/'),
      ),
    )
    await page.reload()
    await expect
      .poll(() => pagesOf(page).then((p) => p.slice(-3)))
      .toEqual([OWN_PAGE, 'mixing', 'settings'])
  })

  test('is last in an arrangement saved before, where it stood among the others', async ({
    page,
    request,
  }) => {
    await writeSidebar(
      request,
      arrangement([
        builtin('present'),
        ...LIBRARY,
        ...TOOLS,
        builtin('chat'),
        builtin('mixing'),
        inAppPage(OWN_PAGE, 'Our page', 'https://a.example/'),
      ]),
    )
    await page.goto('/songs')
    // Automations, new in v0.1.120, comes in right above Mixing.
    await expect
      .poll(() => pagesOf(page).then((p) => p.slice(-4)))
      .toEqual([OWN_PAGE, 'automations', 'mixing', 'settings'])
  })

  test('stays where someone put it by hand before the update', async ({
    page,
    request,
  }) => {
    await test.step('ahead of the other Live pages', async () => {
      await writeSidebar(
        request,
        arrangement([
          builtin('mixing'),
          builtin('present'),
          ...LIBRARY,
          ...TOOLS,
          builtin('chat'),
        ]),
      )
      await page.goto('/songs')
      await expect
        .poll(() => pagesOf(page).then((p) => p.slice(0, 4)))
        .toEqual(['mixing', 'settings', 'present', 'chat'])
    })
    await test.step('in another section', async () => {
      await writeSidebar(
        request,
        arrangement([
          builtin('present'),
          ...LIBRARY,
          ...TOOLS,
          builtin('chat'),
          builtin('mixing', { group: 'library' }),
        ]),
      )
      await page.goto('/songs')
      await expect
        .poll(() => pagesOf(page).then((p) => p.slice(2, 9)))
        .toEqual([
          'songs',
          'bible',
          'schedules',
          'gallery',
          'music',
          'mixing',
          'settings',
        ])
    })
  })

  test('moved from its right-click menu, it stays there after a reload and a new page', async ({
    page,
    request,
  }) => {
    await page.goto('/songs')
    const mixing = page.getByTestId('sidebar-link-mixing')
    await mixing.click({ button: 'right' })
    await page.getByTestId('sidebar-menu-move-up').click()
    await expect
      .poll(() => pagesOf(page).then((p) => p.slice(-3, -1)))
      .toEqual(['mixing', 'settings'])
    const moved = await pagesOf(page)
    await expect
      .poll(async () => JSON.parse(await readSidebar(request)).items)
      .toContainEqual(expect.objectContaining({ id: 'mixing', group: 'tools' }))
    await page.reload()
    await expect.poll(() => pagesOf(page)).toEqual(moved)

    await writeSidebar(
      request,
      withPage(
        await readSidebar(request),
        inAppPage(OWN_PAGE, 'Our page', 'https://a.example/'),
      ),
    )
    await page.reload()
    await expect.poll(() => pagesOf(page)).toEqual([...moved, OWN_PAGE])
  })

  test('in Romanian it is Mixer, and searching settings for "mixaj" finds it', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings')
    await expect(page.getByTestId('sidebar-link-mixing')).toHaveAccessibleName(
      'Mixer',
    )
    await page.getByTestId('settings-search').fill('mixaj')
    await page
      .getByTestId('settings-search-results')
      .getByRole('button', { name: /^Mixer/ })
      .first()
      .click()
    await expect(page).toHaveURL(/\/settings\/mixing/)
  })
})
