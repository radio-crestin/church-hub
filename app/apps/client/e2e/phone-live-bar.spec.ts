import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { contrastRatio } from './helpers/contrast'
import { setQueue } from './helpers/queue'

/**
 * A phone's live bar (CH-318, CH-393): the screen (the way to the control
 * room, its picture alone, no word) at the left, at one size on every page
 * whatever is beside it, and at the right the live content's icon, Stop in
 * danger's rose (a filled square, its name still "Hide"), Previous and Next,
 * all one height. It is on every page while something is on the screens, gone
 * whole while nothing is, and steps aside while the on-screen keyboard shows,
 * back after.
 */

const PHONES = [
  { width: 390, height: 844 },
  { width: 360, height: 740 },
]
const THEMES = ['light', 'dark'] as const

async function createSong(request: APIRequestContext, slideCount = 3) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Live bar ${Date.now()}`,
      slides: Array.from({ length: slideCount }, (_, i) => ({
        content: `<p>Strofa ${i + 1}</p>`,
        sortOrder: i,
      })),
    },
  })
  expect(response.status()).toBe(201)
  return ((await response.json()).data as { id: number }).id
}

async function openGenesisOne(page: Page) {
  await page.goto('/bible')
  await page.getByRole('button', { name: 'Geneza', exact: true }).click()
  await page.getByRole('button', { name: '1', exact: true }).first().click()
  await expect(page.getByText('La început, Dumnezeu')).toBeVisible()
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
    // An unread notification from an earlier spec pops up for 12 seconds over
    // the lines above the tab bar, and a tap there would open that instead.
    expect((await request.post('/api/notifications/read')).ok()).toBe(true)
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
      test(`${theme}, ${phone.width} px: the screen at the left, then the icon, a rose Stop, Previous and Next`, async ({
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

        // In order: the screen at the left edge, the song's icon beside it,
        // then Stop, Previous and Next at the right edge, all one height.
        const box = async (id: string) =>
          (await page.getByTestId(`song-phone-${id}`).boundingBox()) ?? {
            x: 0,
            y: 0,
            width: 0,
            height: 0,
          }
        const row = await Promise.all(
          ['live-thumbnail', 'content', 'hide', 'prev', 'next'].map(box),
        )
        const [room, , , prev, next] = row
        for (const button of row) expect(button.height).toBe(next.height)
        expect(next.height).toBeGreaterThanOrEqual(56)
        expect(next.width).toBeGreaterThanOrEqual(56)
        expect(prev.width).toBe(next.width)
        expect(room.x).toBe(12)
        expect(room.width).toBeGreaterThan(next.width + 30)
        const gaps = row
          .slice(1)
          .map((b, i) => Math.round(b.x - (row[i].x + row[i].width)))
        const [toIcon, toStop, ...between] = gaps
        expect([toIcon, ...between]).toEqual([8, 8, 8])
        expect(toStop).toBeGreaterThanOrEqual(8)
        expect(Math.round(phone.width - (next.x + next.width))).toBe(12)
        await expect(
          page.getByTestId('song-phone-live-thumbnail'),
        ).toHaveAccessibleName('Deschide pagina Proiecție')
        // The live picture alone: no word written beside it.
        await expect(
          page.getByTestId('song-phone-live-thumbnail'),
        ).not.toContainText('Proiecție')

        // Stop still takes what is live off the screens.
        await stop.click()
        await expect.poll(() => isHidden(request)).toBe(true)
      })
    }
  }

  // Typing with it, in every kind of phone: phone-keyboard.spec.ts.
  test('the on-screen keyboard takes the bar aside, back after', async ({
    page,
  }) => {
    await page.setViewportSize(PHONES[0])
    await page.goto('/bible')
    const controls = page.getByTestId('bible-phone-controls')
    await expect(controls).toBeVisible()
    const keyboard = (open: boolean) =>
      page.evaluate((o) => {
        if (o) document.documentElement.dataset.keyboardOpen = ''
        else delete document.documentElement.dataset.keyboardOpen
      }, open)
    await keyboard(true)
    await expect(controls).toBeHidden()
    await expect(page.getByTestId('mobile-tab-bar')).toBeHidden()
    await keyboard(false)
    await expect(controls).toBeVisible()
  })

  for (const theme of THEMES) {
    test(`${theme}: with nothing on the screens no page has the bar, the tab bar alone; it comes and goes with what is on`, async ({
      page,
      request,
    }) => {
      await inTheme(page, theme)
      await page.setViewportSize(PHONES[0])
      for (const [path, bar] of [
        ['/songs', 'mobile-live-strip'],
        [`/songs/${songId}`, 'song-phone-controls'],
        ['/bible', 'bible-phone-controls'],
        ['/present', 'control-room-phone-controls'],
      ]) {
        await page.goto(path)
        const live = page.getByTestId(bar)
        const tabs = page.getByTestId('mobile-tab-bar')
        await expect(live).toBeInViewport()
        const tabsPlace = await tabs.boundingBox()

        // Hidden, as Stop does: no screen, no button, no gap left behind.
        await request.post('/api/presentation/clear')
        await expect(live).toHaveCount(0)
        await expect(
          page.locator('[data-testid$="-live-thumbnail"]'),
        ).toHaveCount(0)
        expect(await tabs.boundingBox()).toEqual(tabsPlace)
        const scrollEnd = await page
          .locator('[data-page-scroll]')
          .first()
          .evaluate((area) => area.getBoundingClientRect().bottom)
        expect(Math.abs(scrollEnd - (tabsPlace?.y ?? 0))).toBeLessThanOrEqual(1)

        // Something put on elsewhere: it is back, with no reload.
        await request.post('/api/presentation/temporary-song', {
          data: { songId, slideIndex: 1 },
        })
        await expect(live).toBeInViewport()
      }
    })
  }

  for (const phone of PHONES) {
    test(`${phone.width} px: the screen keeps its place and size on every page, and with Show beside it`, async ({
      page,
      request,
    }) => {
      const program = await request.post('/api/schedules', {
        data: { title: `E2E Live bar ${Date.now()}` },
      })
      const programId = (await program.json()).data.id as number
      const added = await request.post(`/api/schedules/${programId}/items`, {
        data: { songId },
      })
      expect(added.ok()).toBe(true)
      try {
        await page.setViewportSize(phone)
        const pages = [
          ['/songs', 'mobile-live-strip'],
          [`/songs/${songId}`, 'song-phone'],
          ['/bible', 'bible-phone'],
          [`/schedules/${programId}`, 'schedule-phone'],
          ['/present', 'control-room-phone'],
        ]
        const seen: Record<string, unknown> = {}
        for (const [path, id] of pages) {
          await page.goto(path)
          const screen = page.getByTestId(`${id}-live-thumbnail`)
          await expect(screen).toBeVisible()
          seen[id] = await screen.boundingBox()
        }

        // A verse found, the song still on the screens: Show, whole, beside it.
        await openGenesisOne(page)
        await page.goto(`${page.url()}&verse=3&select=true`)
        const show = page.getByTestId('bible-phone-project')
        await expect(show).toBeVisible({ timeout: 15000 })
        await expect(show).toHaveAccessibleName(/Afișează/)
        expect(
          await show.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true)
        seen['with Show'] = await page
          .getByTestId('bible-phone-live-thumbnail')
          .boundingBox()

        const [first, ...others] = Object.values(seen)
        expect(first).toBeTruthy()
        expect(others, JSON.stringify(seen)).toEqual(others.map(() => first))
      } finally {
        await request.delete(`/api/schedules/${programId}`)
      }
    })
  }

  test('a verse chosen with nothing on the screens: its Show alone in the bar, gone with the choice', async ({
    page,
    request,
  }) => {
    await request.post('/api/presentation/clear-temporary')
    await page.setViewportSize(PHONES[0])
    await openGenesisOne(page)
    const bar = page.getByTestId('bible-phone-controls')
    await expect(bar).toHaveCount(0)
    await page.goto(`${page.url()}&verse=3&select=true`)
    const show = page.getByTestId('bible-phone-project')
    await expect(show).toBeVisible({ timeout: 15000 })
    await expect(show).toHaveAccessibleName(/Afișează/)
    await expect(bar.locator('button')).toHaveCount(1)
    await show.click()
    await expect.poll(() => isHidden(request)).toBe(false)
    await expect(page.getByTestId('bible-phone-live-thumbnail')).toBeVisible()
    await expect(show).toHaveCount(0)
  })

  test('the bar coming covers no line tapped, and going moves nothing under the finger', async ({
    page,
    request,
  }) => {
    const long = await createSong(request, 30)
    const program = await request.post('/api/schedules', {
      data: { title: `E2E Live bar ${Date.now()}` },
    })
    const programId = (await program.json()).data.id as number
    await request.post(`/api/schedules/${programId}/items`, {
      data: { songId: long },
    })
    try {
      await page.setViewportSize(PHONES[0])
      for (const [path, bar, rows] of [
        [`/songs/${long}`, 'song-phone-controls', /^song-slide-\d+$/],
        ['/bible', 'bible-phone-controls', 'bible-verse-row'],
        [
          `/schedules/${programId}`,
          'schedule-phone-controls',
          /^schedule-sub-item-\d+$/,
        ],
      ] as const) {
        await request.post('/api/presentation/clear-temporary')
        if (path === '/bible') await openGenesisOne(page)
        else await page.goto(path)
        if (path.startsWith('/schedules')) {
          await page
            .getByTestId('schedule-item')
            .first()
            .getByText('E2E Live bar')
            .click()
        }
        const row = page.getByTestId(rows)
        const live = page.getByTestId(bar)
        await expect(row.first()).toBeVisible()
        await expect(live).toHaveCount(0)

        // The row right above the tab bar, where the bar comes: it goes on
        // and ends up clear of it.
        const tabsTop = (await page.getByTestId('mobile-tab-bar').boundingBox())
          ?.y as number
        const nearest = await row.evaluateAll(
          (rows, bottom) =>
            rows.findLastIndex(
              (el) => el.getBoundingClientRect().top < bottom - 10,
            ),
          tabsTop,
        )
        const picked = row.nth(nearest)
        const start = await picked.boundingBox()
        if (!start) throw new Error(`${path}: the row picked is not there`)
        expect(start.y + start.height, path).toBeGreaterThan(tabsTop - 65)
        await page.mouse.click(150, start.y + 6)
        await expect(live).toBeInViewport()
        const barTop = (await live.boundingBox())?.y ?? 0
        // Still, over frames the page drew: a busy page draws none for a
        // while, and a list on its way only looks still.
        await expect
          .poll(
            () =>
              picked.evaluate(async (el, barTop) => {
                const { top, bottom } = el.getBoundingClientRect()
                for (let frame = 0; frame < 10; frame++) {
                  await new Promise(requestAnimationFrame)
                  if (el.getBoundingClientRect().top !== top) return 'moving'
                }
                return bottom <= barTop ? 'clear of the bar' : 'covered'
              }, barTop),
            path,
          )
          .toBe('clear of the bar')

        const stop = live.getByRole('button', { name: 'Ascunde' })
        const [topAtPress] = await Promise.all([
          picked.evaluate(
            (el) =>
              new Promise<number>((resolve) => {
                document.addEventListener(
                  'pointerdown',
                  () => resolve(el.getBoundingClientRect().top),
                  { once: true, capture: true },
                )
              }),
          ),
          stop.click(),
        ])
        await expect(stop).toHaveCount(0)
        // Longer than the Bible list waits between two centerings (150 ms).
        const tops = await picked.evaluate(async (el) => {
          const seen = new Set<number>()
          const start = performance.now()
          while (performance.now() - start < 600) {
            seen.add(el.getBoundingClientRect().top)
            await new Promise(requestAnimationFrame)
          }
          return [...seen]
        })
        expect(tops, path).toEqual([topAtPress])
      }
    } finally {
      await request.delete(`/api/schedules/${programId}`)
      await request.delete(`/api/songs/${long}`)
    }
  })

  test('the control room with nothing on the screens has no Show, Stop, Previous or Next, on a phone and on a PC; back as soon as something is on', async ({
    page,
    request,
  }) => {
    for (const [size, id] of [
      [PHONES[0], 'control-room-phone'],
      [{ width: 1440, height: 900 }, 'control-room'],
    ] as const) {
      await page.setViewportSize(size)
      await page.request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await page.goto('/present')
      const lamp = page.getByTestId('control-room-live')
      const next = page.getByTestId(`${id}-next`)
      const prev = page.getByTestId(`${id}-prev`)
      const showOrHide = page.getByRole('button', {
        name: /^(Afișează|Ascunde)/,
      })
      await expect(lamp).toHaveAttribute('data-live', 'true')
      await expect(next).toBeEnabled()
      await expect(showOrHide).toHaveCount(1)

      // Hidden: which song a Show would bring up can't be told from here.
      await showOrHide.click()
      await expect(lamp).toHaveAttribute('data-live', 'false')
      for (const control of [next, prev, showOrHide]) {
        await expect(control).toHaveCount(0)
      }

      // Nothing there at all: the same.
      await request.post('/api/presentation/clear-temporary')
      await page.reload()
      await expect(lamp).toHaveAttribute('data-live', 'false')
      for (const control of [next, prev, showOrHide]) {
        await expect(control).toHaveCount(0)
      }

      // Something put on the screens elsewhere: they are back, with no reload.
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 1 },
      })
      await expect(lamp).toHaveAttribute('data-live', 'true')
      await expect(next).toBeEnabled()
      await expect(prev).toBeEnabled()
      await expect(showOrHide).toHaveCount(1)
    }
  })
  test('a filled queue with nothing on the screens: on a PC Next is there and starts it, on a phone the bar stays gone and a tap on its slide starts it', async ({
    page,
    request,
  }) => {
    const liveSlide = async () => {
      const { data } = await (
        await request.get('/api/presentation/state')
      ).json()
      return data.isHidden
        ? null
        : data.temporaryContent?.data?.currentSlideIndex
    }
    await request.post('/api/presentation/clear-temporary')
    await setQueue(request, [songId])
    try {
      await page.setViewportSize({ width: 1440, height: 900 })
      await page.goto('/present')
      const next = page.getByTestId('control-room-next')
      const prev = page.getByTestId('control-room-prev')
      const show = page.getByRole('button', { name: /^Afișează/ })
      await expect(next).toBeEnabled()
      await expect(prev).toBeDisabled()
      await expect(show).toHaveCount(0)
      await next.click()
      await expect.poll(liveSlide).toBe(0)
      await expect(prev).toBeEnabled()

      // Hidden while the queue runs: Next goes on from there, still no Show.
      await page.keyboard.press('Escape')
      await expect.poll(liveSlide).toBe(null)
      await expect(show).toHaveCount(0)
      await next.click()
      await expect.poll(liveSlide).toBe(1)

      // Emptied: nothing to start, so no Next.
      await request.post('/api/presentation/clear-temporary')
      await expect(next).toBeEnabled()
      await page.getByTestId('queue-clear').click()
      await page
        .getByTestId('queue-clear-confirm')
        .getByRole('button', { name: 'Golește' })
        .click()
      await expect(page.getByTestId('queue-empty')).toBeVisible()
      await expect(next).toHaveCount(0)
      await expect(prev).toHaveCount(0)

      await setQueue(request, [songId])
      await page.setViewportSize(PHONES[0])
      await page.reload()
      const slide = page.getByTestId('schedule-sub-item-0')
      const bar = page.getByTestId('control-room-phone-controls')
      await page.getByTestId('schedule-item').first().click()
      await expect(slide).toBeVisible()
      await expect(bar).toHaveCount(0)
      await slide.click()
      await expect.poll(liveSlide).toBe(0)
      await expect(bar).toBeVisible()
      await expect(page.getByTestId('control-room-phone-next')).toBeEnabled()
    } finally {
      await setQueue(request, [])
    }
  })
})
