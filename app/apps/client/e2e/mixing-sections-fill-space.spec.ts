import { expect, type Locator, type Page, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { clearStage } from './helpers/clear-stage'
import { setMixingPane } from './helpers/mixing-panes'

/**
 * A section uses the room it is given (CH-357): an empty state alone in its
 * place fills it, its text in the middle, and cards leave no hole beside or
 * under them, nor a stretched one inside them, whatever the window's size
 * and wherever a pane's edge is dragged.
 */

const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 800 },
  { width: 1600, height: 1000 },
  { width: 2400, height: 1350 },
]
const SIZE_NAMES = SIZES.map((s) => ({ ...s, name: `${s.width}px` }))

interface Box {
  x: number
  y: number
  width: number
  height: number
}

async function boxOf(locator: Locator): Promise<Box> {
  await expect(locator).toBeVisible()
  const box = await locator.boundingBox()
  if (!box) throw new Error(`${locator} has no box`)
  return box
}

const bottom = (box: Box) => box.y + box.height

/** The box around everything an element holds. */
function contentOf(locator: Locator): Promise<Box> {
  return locator.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    const { x, y, width, height } = range.getBoundingClientRect()
    return { x, y, width, height }
  })
}

/** `empty` reaches the sides and the bottom of `place`, its text in its middle. */
async function expectFills(empty: Locator, place: Locator, padding = 0) {
  await expect(async () => {
    const [box, room, text] = [
      await boxOf(empty),
      await boxOf(place),
      await contentOf(empty),
    ]
    expect(Math.abs(box.x - padding - room.x)).toBeLessThanOrEqual(2)
    expect(Math.abs(box.width + 2 * padding - room.width)).toBeLessThanOrEqual(
      4,
    )
    expect(Math.abs(bottom(box) + padding - bottom(room))).toBeLessThanOrEqual(
      2,
    )
    const offX = text.x + text.width / 2 - (box.x + box.width / 2)
    const offY = text.y + text.height / 2 - (box.y + box.height / 2)
    expect(Math.abs(offX)).toBeLessThanOrEqual(2)
    expect(Math.abs(offY)).toBeLessThanOrEqual(2)
  }).toPass({ timeout: 10_000 })
}

/** The page scrolls no further than the window: nothing was pushed past it. */
async function expectNoPageScroll(page: Page) {
  const extra = await page
    .locator('[data-page-scroll]')
    .evaluate((el) => el.scrollHeight - el.clientHeight)
  expect(extra).toBeLessThanOrEqual(1)
}

/**
 * Cards one under another leave a normal gap, ones side by side end level,
 * and none is taller than what it holds.
 */
async function expectNoHoles(cards: Locator) {
  const boxes = await cards.evaluateAll((all) =>
    all.map((el) => {
      const box = el.getBoundingClientRect()
      // A closed dialog holds no room.
      const held = [...el.children]
        .map((child) => child.getBoundingClientRect())
        .filter((child) => child.height > 0)
      return {
        name: el.getAttribute('data-testid'),
        left: box.left,
        right: box.right,
        top: box.top,
        bottom: box.bottom,
        spare: box.bottom - Math.max(box.top, ...held.map((h) => h.bottom)),
      }
    }),
  )
  expect(boxes.length).toBeGreaterThan(3)
  const left = Math.min(...boxes.map((b) => b.left))
  const right = Math.max(...boxes.map((b) => b.right))
  const rows: (typeof boxes)[] = []
  for (const box of boxes) {
    const row = rows.find((r) => Math.abs(r[0].top - box.top) <= 1)
    if (row) row.push(box)
    else rows.push([box])
  }
  let above: number | null = null
  for (const row of rows) {
    const name = row.map((b) => b.name).join(' + ')
    for (const box of row) {
      expect(Math.abs(box.bottom - row[0].bottom), name).toBeLessThanOrEqual(1)
      expect(box.spare, `inside ${box.name}`).toBeLessThanOrEqual(24)
    }
    expect(Math.min(...row.map((b) => b.left)) - left, name).toBeLessThan(2)
    expect(right - Math.max(...row.map((b) => b.right)), name).toBeLessThan(2)
    if (above !== null) {
      const gap = row[0].top - above
      expect(gap, `above ${name}`).toBeGreaterThan(0)
      expect(gap, `above ${name}`).toBeLessThanOrEqual(24)
    }
    above = row[0].bottom
  }
}

/** Drags the divider left of the pane by `by` pixels. */
async function dragDividerOf(page: Page, pane: Locator, by: number) {
  const beside = await boxOf(pane)
  let at: { x: number; y: number } | null = null
  for (const candidate of await page.locator('[role="separator"]').all()) {
    const box = await candidate.boundingBox()
    if (box && box.height > 200 && box.x < beside.x && box.x > beside.x - 40)
      at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  }
  if (!at) throw new Error('no divider beside the pane')
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  await page.mouse.move(at.x + by, at.y, { steps: 20 })
  await page.mouse.up()
}

test.beforeEach(async ({ page, request }) => {
  await setAppLanguage(page, 'ro')
  await request.post('/api/mixing/disconnect')
})

for (const { name, ...viewport } of SIZE_NAMES) {
  test.describe(name, () => {
    test.use({ viewport })

    test('the Mixer view with no mixer says so over the whole view', async ({
      page,
    }) => {
      await page.goto('/mixing')
      await expectFills(
        page.getByTestId('mixing-no-console'),
        page.getByTestId('mixing-view-panel-mixer'),
      )
      // Its Detail pane needs its height: a short window scrolls.
      if (viewport.height > 900) await expectNoPageScroll(page)
    })

    test('Settings › Devices leaves no hole beside, under or in its cards, before and after a search', async ({
      page,
    }) => {
      await page.route('**/api/mixing/discover', (route) =>
        route.fulfill({
          json: {
            data: [1, 2, 3, 4, 5].map((n) => ({
              kind: 'x32',
              host: `192.0.2.${n}`,
              port: 10023,
              model: 'X32',
              name: `Mixer ${n}`,
            })),
          },
        }),
      )
      await page.goto('/mixing?view=settings&section=devices')
      const find = page.getByTestId('mixing-find-consoles')
      await expect(find).toBeVisible()
      const cards = page.locator(
        '[data-testid="mixing-setup-devices"] .bg-panel:not(.bg-panel .bg-panel)',
      )
      await expect(
        cards.filter({ has: page.getByRole('textbox') }),
      ).toHaveCount(1)
      await expectNoHoles(cards)

      await page.getByTestId('mixing-search-network').click()
      await expect(find.getByRole('listitem')).toHaveCount(5)
      await expectNoHoles(cards)
    })

    test('Routing and effects with no mixer fills its page', async ({
      page,
    }) => {
      await page.goto('/mixing?view=console&part=effects')
      const empty = page.getByTestId('mixing-routing-fx-offline')
      await expectFills(empty, page.getByTestId('mixing-routing-fx-effects'))
    })

    test('Recordings with none fills the view', async ({ page }) => {
      await page.route('**/api/mixing/tools/recording_list', (route) =>
        route.fulfill({
          json: {
            data: { recordings: [], pendingRestores: [], playing: null },
          },
        }),
      )
      await page.goto('/mixing?view=recordings')
      const empty = page.getByTestId('mixing-recordings-empty')
      await expect(empty).toBeVisible()
      const box = await boxOf(empty)
      const view = await boxOf(page.getByTestId('mixing-recordings'))
      expect(Math.abs(bottom(box) - bottom(view))).toBeLessThanOrEqual(2)
      expect(view.width - box.width).toBeLessThanOrEqual(8)
      await expectNoPageScroll(page)
    })

    test('a page with nothing in it fills its panel', async ({ page }) => {
      await page.route('**/api/notifications*', (route) =>
        route.fulfill({ json: { data: [] } }),
      )
      await page.goto('/notifications')
      const panel = page.getByTestId('notifications-panel')
      // The panel's padding and border.
      await expectFills(panel.locator('[data-fills-page]'), panel, 13)
      await expectNoPageScroll(page)
    })
  })
}

test.describe('panes and lists', () => {
  test.use({ viewport: { width: 1600, height: 1000 } })

  for (const [path, api, panel] of [
    ['/songs', '/api/song-bookmarks', 'bookmarks-list'],
    ['/bible', '/api/bible-bookmarks', 'bible-bookmarks-list'],
  ]) {
    test(`${path}: bookmarks with none say so over their whole panel`, async ({
      page,
      request,
    }) => {
      const { data } = await (await request.get(api)).json()
      for (const { id } of data as { id: number }[])
        await request.delete(`${api}/${id}`)
      // Notes stand among the songs' bookmarks.
      const notes = '/api/song-bookmark-notes'
      for (const { id } of (await (await request.get(notes)).json()).data)
        await request.delete(`${notes}/${id}`)
      await page.goto(path)
      const list = page.getByTestId(panel)
      // The Bible starts with its bookmarks folded.
      if (path === '/bible')
        await page
          .getByTestId('bible-bookmarks-panel')
          .locator('button[aria-expanded="false"]')
          .first()
          .click()
      await expectFills(list.locator('[data-fills-page]'), list)
    })
  }

  test('the no-mixer message follows its view when a pane is dragged wider and narrower', async ({
    page,
  }) => {
    await page.goto('/mixing?view=mixer')
    const empty = page.getByTestId('mixing-no-console')
    const view = page.getByTestId('mixing-view-panel-mixer')
    const changes = page.getByTestId('mixing-pane-changes')
    await expectFills(empty, view)
    const before = (await boxOf(empty)).width

    await dragDividerOf(page, changes, -200)
    await expect
      .poll(async () => (await boxOf(empty)).width)
      .toBeLessThan(before - 100)
    await expectFills(empty, view)

    await dragDividerOf(page, changes, 150)
    await expect
      .poll(async () => (await boxOf(empty)).width)
      .toBeGreaterThan(before - 100)
    await expectFills(empty, view)
  })

  test('Equipment lists over the whole width, and ends level with the microphone open beside it', async ({
    page,
  }) => {
    await page.goto('/mixing?view=settings&section=equipment')
    const list = page.getByTestId('mixing-equipment-list')
    const section = page.getByTestId('mixing-equipment')
    const card = page.locator('section', { has: list }).last()
    const whole = await boxOf(section)
    expect((await boxOf(card)).width).toBeGreaterThan(whole.width - 4)

    await list
      .getByRole('button', { name: /Shure SM58/ })
      .first()
      .click()
    const editor = page.getByRole('region', { name: 'Microfon', exact: true })
    await expect(editor.getByRole('heading').first()).toBeVisible()
    await expect(async () => {
      const [left, right] = [await boxOf(card), await boxOf(editor)]
      expect(left.width).toBeLessThan(320)
      expect(Math.abs(bottom(left) - bottom(right))).toBeLessThanOrEqual(2)
      expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(2)
    }).toPass({ timeout: 10_000 })
  })
})

test('the stream mix with no channels shows every fader, Master too, with its message', async ({
  page,
  request,
}) => {
  // Whatever channels an earlier spec left in the stream's mix.
  const tool = (name: string, data: object = {}) =>
    request.post(`/api/mixing/tools/${name}`, { data })
  const { config } = (await (await tool('broadcast_get')).json()).data
  const emptied = await tool('broadcast_apply', {
    config: { ...config, channels: [] },
    label: 'No channels',
  })
  expect(emptied.ok(), await emptied.text()).toBe(true)
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/mixing?mixer=virtual')
  const desk = page.getByRole('region', { name: 'Pupitrul transmisiunii' })
  await expect(desk).toBeVisible()
  expect(
    await desk.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1)
})

test('the no-mixer message takes the room of a pane that is closed, and gives it back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1600, height: 1000 })
  await page.goto('/mixing?view=mixer')
  const empty = page.getByTestId('mixing-no-console')
  const detail = page.getByTestId('mixing-pane-detail')
  await expect(detail).toBeVisible()
  const [before, below] = [await boxOf(empty), await boxOf(detail)]
  expect(below.y - bottom(before)).toBeLessThanOrEqual(24)

  await setMixingPane(page, 'detail', false)
  await expect(detail).toBeHidden()
  await expect
    .poll(async () => Math.abs(bottom(await boxOf(empty)) - bottom(below)))
    .toBeLessThanOrEqual(2)

  await setMixingPane(page, 'detail', true)
  await expect
    .poll(async () => Math.abs(bottom(await boxOf(empty)) - bottom(before)))
    .toBeLessThanOrEqual(2)
})

test('in a very short window the no-mixer button can still be reached', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 320 })
  await page.goto('/mixing')
  const open = page.getByTestId('mixing-open-setup')
  await expect(open).toBeVisible()
  // By the wheel, as a user would: what can't scroll there stays cut off.
  // Clear of the corner where a notification may pop up.
  await page.mouse.move(500, 200)
  await expect(async () => {
    await page.mouse.wheel(0, 120)
    await expect(open).toBeInViewport({ ratio: 1, timeout: 300 })
  }).toPass({ timeout: 10_000 })
  await open.click()
  await expect(page).toHaveURL(/view=settings/)
})

test('the library sync cards hold no hole when one list is long and the other empty', async ({
  page,
  request,
}) => {
  const ids: number[] = []
  try {
    for (let n = 1; n <= 12; n++) {
      const made = await request.post('/api/schedules', {
        data: { title: `Fill the space ${n}` },
      })
      expect(made.status()).toBe(201)
      ids.push((await made.json()).data.id)
    }
    for (const viewport of SIZES.slice(1)) {
      await page.setViewportSize(viewport)
      await page.goto('/settings/backup')
      const waiting = page.getByTestId('sync-pending-list')
      await expect(waiting).toContainText('Fill the space 12')
      const received = page
        .getByRole('heading', { name: 'Primite de pe alte dispozitive' })
        .locator('xpath=ancestor::div[contains(@class, "border")][1]')
      for (const card of [waiting, received]) {
        const [box, held] = [await boxOf(card), await contentOf(card)]
        expect(
          bottom(box) - bottom(held),
          `under the text of a card at ${viewport.width}px`,
        ).toBeLessThanOrEqual(24)
      }
      const [a, b] = [await boxOf(waiting), await boxOf(received)]
      const isBeside = Math.abs(a.y - b.y) <= 1
      if (isBeside)
        expect(Math.abs(bottom(a) - bottom(b))).toBeLessThanOrEqual(1)
      else expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1)
    }
  } finally {
    for (const id of ids) await request.delete(`/api/schedules/${id}`)
  }
})

test('with a microphone open, the stage list beside it still shows what is on each input', async ({
  page,
  request,
}) => {
  await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
  await clearStage(request)
  try {
    for (const [name, channel] of [
      ['Mic Ana', 1],
      ['Mic Dan', 2],
    ] as const)
      expect(
        (
          await request.post('/api/mixing/tools/room_set_mic', {
            data: { name, input: { channel } },
          })
        ).ok(),
      ).toBe(true)
    for (const width of [1200, 1280, 1366, 1600]) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/mixing?view=settings&section=stage')
      const items = page.locator('[data-testid^="mixing-stage-item-mic-"]')
      await items.filter({ hasText: 'Mic Ana' }).click()
      await expect(page.getByTestId('mixing-stage-mic-editor')).toBeVisible()
      const other = items.filter({ hasText: 'Mic Dan' })
      // Too narrow for both, the list gives way to the editor.
      if (!(await other.isVisible())) continue
      const cut = await other.evaluate((el) =>
        Math.max(
          ...[el, ...el.querySelectorAll('*')].map(
            (part) => part.scrollWidth - part.clientWidth,
          ),
        ),
      )
      expect(cut, `the name is cut at ${width}px`).toBeLessThanOrEqual(1)
    }
  } finally {
    await clearStage(request)
  }
})

test('at 1280 a Settings list stays beside what is open, however wide its names make the side menu', async ({
  page,
  request,
}) => {
  await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
  await clearStage(request)
  try {
    const made = await request.post('/api/mixing/tools/room_set_mic', {
      data: { name: 'Mic Ana', input: { channel: 1 } },
    })
    expect(made.ok()).toBe(true)
    await page.setViewportSize({ width: 1280, height: 800 })
    // As wide as its own names may stretch it (“Remote access unavailable”).
    await page.addInitScript(() => localStorage.setItem('sidebar-width', '288'))
    await page.goto('/mixing?view=settings&section=equipment')
    const row = page.getByTestId('mixing-equipment-list-row-shure-sm58')
    await row.click()
    await expect(page.getByTestId('mixing-equipment-detail')).toBeVisible()
    await expect(row).toBeVisible()

    await page.goto('/mixing?view=settings&section=stage')
    const mic = page
      .locator('[data-testid^="mixing-stage-item-mic-"]')
      .filter({ hasText: 'Mic Ana' })
    await mic.click()
    await expect(page.getByTestId('mixing-stage-mic-editor')).toBeVisible()
    await expect(mic).toBeVisible()
  } finally {
    await clearStage(request)
  }
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('a Mixing settings page starts right under the tabs, whatever its header holds', async ({
    page,
  }) => {
    for (const section of ['stage', 'people', 'equipment', 'devices']) {
      await page.goto(`/mixing?view=settings&section=${section}`)
      const tabs = page.getByTestId('workspace-pinned')
      const way = page.getByRole('button', { name: 'Înapoi la Setări' })
      await expect(async () => {
        const above = await boxOf(page.getByTestId('mixing-control-bar'))
        const [bar, back] = [await boxOf(tabs), await boxOf(way)]
        const words = await boxOf(
          page.getByTestId(`mixing-setup-${section}`).locator('p').first(),
        )
        expect(bar.y - bottom(above), section).toBeLessThanOrEqual(24)
        // The way back is in the phone's top bar; the page's own words are the
        // first thing under the tabs, not behind them.
        expect(bottom(back), section).toBeLessThanOrEqual(above.y)
        expect(words.y - bottom(bar), section).toBeGreaterThanOrEqual(0)
        expect(words.y - bottom(bar), section).toBeLessThanOrEqual(24)
      }).toPass({ timeout: 10_000 })
    }
  })

  test('a program with a long title keeps its menu on the screen', async ({
    page,
    request,
  }) => {
    const made = await request.post('/api/schedules', {
      data: {
        title: 'Slujba de seară de duminică, cu invitați și corul de copii',
      },
    })
    const { id } = (await made.json()).data
    try {
      await page.goto('/schedules')
      const title = page.getByRole('heading', { name: /^Slujba de seară/ })
      await expect(title).toBeVisible()
      for (const menu of await page
        .getByTestId('schedule-card-actions-menu')
        .all()) {
        const box = await boxOf(menu)
        expect(box.x + box.width).toBeLessThanOrEqual(390)
      }
    } finally {
      await request.delete(`/api/schedules/${id}`)
    }
  })
})
