import { expect, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import {
  addChatUser,
  addRoom,
  deleteRooms,
  sendMessage,
} from './helpers/chat-api'
import { contrastRatio } from './helpers/contrast'
import { readSidebar, writeSidebar } from './helpers/sidebar-setting'

/**
 * A phone's navigation (CH-319): Music has the last tab, in place of "Mai
 * multe"; every other page opens from the menu button at the top left, a
 * raised square easy to see in both themes, on the title's line. While
 * messages wait unread and Messages has no tab, a dot sits on that button.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const

async function inTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
  await page.addInitScript((t) => {
    localStorage.setItem('church-hub-theme', t)
    localStorage.setItem('church-hub-theme-preference', t)
  }, theme)
}

async function middleOf(page: Page, testId: string) {
  const box = await page.getByTestId(testId).boundingBox()
  return (box?.y ?? 0) + (box?.height ?? 0) / 2
}

test.describe('A phone’s tabs and menu button', () => {
  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'ro')
  })

  for (const theme of THEMES) {
    for (const phone of PHONES) {
      test(`${theme}, ${phone.width} px: Music is the last tab, the menu button stands out on the title's line`, async ({
        page,
      }) => {
        await inTheme(page, theme)
        await page.setViewportSize(phone)
        await page.goto('/songs?fromSong=true')

        const tabs = page.getByTestId('mobile-tab-bar').getByRole('link')
        await expect(tabs).toHaveCount(5)
        await expect(tabs.last()).toHaveAttribute(
          'data-testid',
          'mobile-tab-music',
        )
        await expect(tabs.last()).toHaveText('Muzică')
        await expect(page.getByTestId('mobile-tab-more')).toHaveCount(0)

        // The menu button: 40px, raised off the page, its icon 3:1 at least,
        // level with the title.
        const menu = page.getByTestId('phone-menu-button')
        await expect(menu).toHaveAccessibleName('Deschide meniul')
        const box = await menu.boundingBox()
        expect(box?.width ?? 0).toBeGreaterThanOrEqual(40)
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(40)
        expect(box?.x ?? 0).toBeGreaterThanOrEqual(0)
        expect(
          Math.abs(
            (await middleOf(page, 'phone-menu-button')) -
              (await middleOf(page, 'page-title')),
          ),
        ).toBeLessThanOrEqual(4)
        const [fill, colour, pageFill] = await menu.evaluate((el) => [
          getComputedStyle(el).backgroundColor,
          getComputedStyle(el).color,
          getComputedStyle(el.closest('main') as Element).backgroundColor,
        ])
        expect(fill).not.toBe(pageFill)
        expect(contrastRatio(colour, fill)).toBeGreaterThanOrEqual(3)

        // Music opens its page, its tab current.
        await page.getByTestId('mobile-tab-music').click()
        await expect(page).toHaveURL(/\/music/)
        await expect(page.getByTestId('mobile-tab-music')).toHaveAttribute(
          'aria-current',
          'page',
        )

        // The menu opens from the top left.
        await page.getByTestId('phone-menu-button').click()
        await expect
          .poll(
            async () =>
              (await page.getByTestId('main-sidebar').boundingBox())?.x,
          )
          .toBe(0)
      })
    }
  }

  test('a page with no header of its own still has the menu button', async ({
    page,
  }) => {
    await page.setViewportSize(PHONES[1])
    await page.goto('/no-such-page')
    await expect(page.getByTestId('page-not-found')).toBeVisible()
    const menu = page.getByTestId('phone-menu-button')
    await expect(menu).toHaveCount(1)
    await expect(menu).toBeInViewport()
    await menu.click()
    await expect
      .poll(
        async () => (await page.getByTestId('main-sidebar').boundingBox())?.x,
      )
      .toBe(0)

    // A page with its header keeps its own, the layout's gone.
    await page.goto('/songs?fromSong=true')
    await expect(page.getByTestId('page-header')).toBeVisible()
    await expect(page.getByTestId('phone-menu-button')).toHaveCount(1)
  })

  test('while messages wait unread and Messages has no tab, a dot sits on the menu button', async ({
    page,
    request,
    baseURL,
  }) => {
    const sidebar = await readSidebar(request)
    const users: number[] = []
    const room = await addRoom(request, `E2E Menu dot ${Date.now()}`)
    try {
      // Messages hidden from the sidebar, so it has no tab. A configuration
      // that doesn't name it yet would get it back, shown: name it hidden.
      const config = JSON.parse(sidebar) as {
        items: Record<string, unknown>[]
      }
      const chat = config.items.find((item) => item.id === 'chat')
      if (chat) chat.isVisible = false
      else {
        config.items.push({
          ...config.items[0],
          id: 'chat',
          type: 'builtin',
          builtinId: 'chat',
          order: config.items.length,
          isVisible: false,
        })
      }
      await writeSidebar(request, JSON.stringify(config))

      await page.setViewportSize(PHONES[0])
      await page.goto('/songs?fromSong=true')
      await expect(page.getByTestId('mobile-tab-songs')).toBeVisible()
      await expect(page.getByTestId('mobile-tab-chat')).toHaveCount(0)

      const singer = await addChatUser(request, ['chat.use'], users)
      const sent = await sendMessage(
        baseURL as string,
        singer.token,
        room.id,
        `Începem la 10 ${Date.now()}`,
      )
      expect(sent.status).toBe(201)

      await expect(page.getByTestId('phone-menu-unread')).toBeVisible()
      await expect(page.getByTestId('phone-menu-button')).toHaveAccessibleName(
        'Deschide meniul, mesaje necitite',
      )
    } finally {
      await writeSidebar(request, sidebar)
      await deleteRooms(request, [room])
      for (const id of users) {
        await request.delete(`/api/users/${id}`).catch(() => {})
      }
    }
  })
})
