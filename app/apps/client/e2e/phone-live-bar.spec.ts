import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { addRoom, deleteRooms, openRoom } from './helpers/chat-api'
import { contrastRatio } from './helpers/contrast'

/**
 * A phone's live bar (CH-318): Stop in danger's rose, a filled square, its
 * name still "Hide"; Previous and Next compact, the way to the control room
 * ("Proiecție") taking the free room, as tall as they are; and the bar, or
 * the live strip, out of the way while a message is typed, back on blur. A
 * search keeps it: a verse found is shown from there.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Live bar ${Date.now()}`,
      slides: [0, 1, 2].map((i) => ({
        content: `<p>Strofa ${i + 1}</p>`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function isHidden(request: APIRequestContext) {
  const state = (await (await request.get('/api/presentation/state')).json())
    .data
  return state.isHidden || !state.temporaryContent
}

async function inTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.route('**/api/settings/app_settings/theme', (route) =>
    route.fulfill({ json: { data: { key: 'theme', value: theme } } }),
  )
  await page.addInitScript((t) => {
    localStorage.setItem('church-hub-theme', t)
    localStorage.setItem('church-hub-theme-preference', t)
  }, theme)
}

/** The colour an element paints on the bar: its own fill over the bar's. */
async function backgroundOf(page: Page, testId: string) {
  return page.getByTestId(testId).evaluate((el) => {
    const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number)
    const [r, g, b, a = 1] = parse(getComputedStyle(el).backgroundColor)
    let parent = el.parentElement
    let under = 'rgb(255, 255, 255)'
    while (parent) {
      const colour = getComputedStyle(parent).backgroundColor
      if (parse(colour)[3] !== 0) {
        under = colour
        break
      }
      parent = parent.parentElement
    }
    const [ur, ug, ub] = parse(under)
    const mix = (x: number, y: number) => Math.round(x * a + y * (1 - a))
    return `rgb(${mix(r, ur)}, ${mix(g, ug)}, ${mix(b, ub)})`
  })
}

test.describe('The live bar on a phone', () => {
  let songId: number

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'ro')
    songId = await createSong(request)
    await request.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/clear-temporary').catch(() => {})
    await request.delete(`/api/songs/${songId}`).catch(() => {})
  })

  for (const theme of THEMES) {
    for (const phone of PHONES) {
      test(`${theme}, ${phone.width} px: a rose Stop, compact Next, the control room taking the free room`, async ({
        page,
        request,
      }) => {
        await inTheme(page, theme)
        await page.setViewportSize(phone)
        await page.goto(`/songs/${songId}`)
        const stop = page.getByTestId('song-phone-hide')
        await expect(stop).toBeVisible({ timeout: 15000 })

        // Stop: a filled square in rose, 3:1 at least, no "Live" word.
        await expect(stop).toHaveAccessibleName('Ascunde')
        await expect(stop.locator('svg')).toHaveAttribute(
          'fill',
          'currentColor',
        )
        const colour = await stop.evaluate((el) => getComputedStyle(el).color)
        const danger = await page.evaluate(() =>
          getComputedStyle(document.documentElement)
            .getPropertyValue('--ch-danger')
            .trim(),
        )
        expect(colour).toBe(
          await page.evaluate((c) => {
            const probe = document.createElement('span')
            probe.style.color = c
            document.body.append(probe)
            const value = getComputedStyle(probe).color
            probe.remove()
            return value
          }, danger),
        )
        expect(
          contrastRatio(colour, await backgroundOf(page, 'song-phone-hide')),
        ).toBeGreaterThanOrEqual(3)
        await expect(page.getByTestId('song-phone-controls')).not.toContainText(
          /Live/i,
        )

        // The control room's button takes the free room, as tall as Next;
        // Previous and Next compact, side by side, all on the screen.
        const box = async (id: string) =>
          (await page.getByTestId(`song-phone-${id}`).boundingBox()) ?? {
            x: 0,
            y: 0,
            width: 0,
            height: 0,
          }
        const room = await box('live-thumbnail')
        const prev = await box('prev')
        const next = await box('next')
        expect(room.height).toBe(next.height)
        expect(room.width).toBeGreaterThan(next.width + 40)
        expect(Math.abs(next.width - prev.width)).toBeLessThanOrEqual(8)
        expect(next.width).toBeLessThanOrEqual(60)
        expect(next.x + next.width).toBeLessThanOrEqual(phone.width)
        await expect(
          page.getByTestId('song-phone-live-thumbnail'),
        ).toHaveAccessibleName('Deschide pagina Proiecție')
        // Its word whole, at 360 px too (a smaller picture there).
        const word = page
          .getByTestId('song-phone-live-thumbnail')
          .getByText('Proiecție')
        await expect(word).toBeVisible()
        expect(
          await word.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)

        // Stop still takes what is live off the screens.
        await stop.click()
        await expect.poll(() => isHidden(request)).toBe(true)
      })
    }
  }

  test('while a message is typed the live strip steps aside, back on blur; a search keeps the controls', async ({
    page,
    request,
  }) => {
    await page.setViewportSize(PHONES[0])
    const room = await addRoom(request, `E2E Bar ${Date.now()}`)
    try {
      await page.goto('/chat')
      await openRoom(page, room.name)
      const strip = page.getByTestId('mobile-live-strip')
      await expect(strip).toBeVisible()
      const composer = page.getByTestId('chat-composer').getByRole('textbox')

      await composer.focus()
      await expect(strip).toBeHidden()
      await expect(page.getByTestId('mobile-tab-bar')).toBeVisible()
      await page.keyboard.type('Ne vedem la 10')
      await expect(strip).toBeHidden()

      await composer.blur()
      await expect(strip).toBeVisible()

      // The Bible's search keeps its controls: a verse found shows from there.
      await page.goto('/bible')
      const controls = page.getByTestId('bible-phone-controls')
      await expect(controls).toBeVisible()
      await page.getByTestId('bible-search').focus()
      await expect(controls).toBeVisible()
    } finally {
      await deleteRooms(request, [room])
    }
  })
})
