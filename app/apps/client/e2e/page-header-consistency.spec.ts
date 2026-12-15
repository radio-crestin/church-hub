import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

/**
 * Every page has the same top bar: the phone's menu, the way back where there
 * is one, the title, its facts, then the actions. The title sits in the same
 * place on every page (on Settings pages, in the same place in the settings
 * pane), 18px and semibold, 16px above the page's content, with no line of
 * explanation under it. On a phone each control in the bar takes taps 44px
 * around it, and the way back comes after the menu, before the title.
 */

const SIZES = [
  { name: 'computer', width: 1440, height: 900 },
  { name: 'phone', width: 390, height: 844 },
] as const
type Size = (typeof SIZES)[number]['name']

interface Ids {
  song: number
  schedule: number
}

interface PageCase {
  path: string | ((ids: Ids) => string)
  /** Settings pages put their bar in the settings pane on a computer. */
  group: 'app' | 'settings'
  /** Where the bar has a way back: on every size, or on a phone only. */
  back?: 'always' | 'phone'
}

const PAGES: PageCase[] = [
  { path: '/songs', group: 'app' },
  { path: ({ song }) => `/songs/${song}`, group: 'app', back: 'always' },
  { path: '/songs/discover', group: 'app', back: 'always' },
  { path: '/bible', group: 'app' },
  { path: '/schedules', group: 'app' },
  {
    path: ({ schedule }) => `/schedules/${schedule}`,
    group: 'app',
    back: 'always',
  },
  { path: '/schedules/new', group: 'app', back: 'always' },
  { path: '/present', group: 'app' },
  { path: '/music', group: 'app' },
  { path: '/mixing', group: 'app' },
  { path: '/livestream', group: 'app' },
  { path: '/gallery', group: 'app' },
  { path: '/chat', group: 'app' },
  { path: '/notifications', group: 'app' },
  { path: '/song-key', group: 'app' },
  { path: '/live-translation', group: 'app' },
  { path: '/settings/appearance', group: 'settings', back: 'phone' },
  { path: '/settings/screens', group: 'settings', back: 'phone' },
  { path: '/settings/songs', group: 'settings', back: 'phone' },
  { path: '/settings/songs/song-search', group: 'settings', back: 'always' },
  { path: '/settings/livestream/obs', group: 'settings', back: 'always' },
]

const pathOf = (page: PageCase, ids: Ids) =>
  typeof page.path === 'string' ? page.path : page.path(ids)

async function createSong(request: APIRequestContext) {
  const response = await request.post('/api/songs', {
    data: {
      title: `E2E Header ${Date.now()}`,
      slides: [{ content: 'Primul vers', type: 'verse' }],
    },
  })
  expect(response.status()).toBe(201)
  return (await response.json()).data.id as number
}

async function createSchedule(request: APIRequestContext) {
  const response = await request.post('/api/schedules', {
    data: { title: `E2E Header ${Date.now()}` },
  })
  expect(response.ok()).toBe(true)
  return (await response.json()).data.id as number
}

interface HeaderFacts {
  headers: number
  title: { x: number; y: number; fontSize: string; fontWeight: string }
  /** Space from the bar to the element under it. */
  gapBelow: number | null
  paragraphs: number
  back: { x: number; afterMenu: boolean; beforeTitle: boolean } | null
  /** Controls whose taps don't reach 44px around them. */
  smallTargets: string[]
}

/** What the open page's top bar looks like, measured in the page. */
function measureHeader(page: Page): Promise<HeaderFacts> {
  return page.evaluate(() => {
    const visible = (el: Element) => (el as HTMLElement).offsetParent !== null
    const headers = [
      ...document.querySelectorAll('main [data-testid="page-header"]'),
    ].filter(visible)
    const header = headers[0] as HTMLElement
    const h1 = header.querySelector('[data-testid="page-title"]') as Element
    const titleBox = h1.getBoundingClientRect()
    const style = getComputedStyle(h1)
    const next = header.nextElementSibling
    const backButton = [
      ...header.querySelectorAll('[data-testid$="-back"]'),
    ].find(visible)
    const menu = header.querySelector('[data-testid="phone-menu-button"]')
    const position = (a: Element, b: Element) => a.compareDocumentPosition(b)

    const hits = (control: Element, x: number, y: number) => {
      const hit = document.elementFromPoint(x, y)
      return !!hit && (control === hit || control.contains(hit))
    }
    const smallTargets = [...header.querySelectorAll('button, a[href]')]
      .filter(visible)
      .filter((control) => {
        const box = control.getBoundingClientRect()
        const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2]
        // Up and down nothing else is near; sideways a neighbour 8px away
        // shares the overlap, so only the width is checked there.
        const reachesVertically =
          hits(control, cx, cy - 21) && hits(control, cx, cy + 21)
        const after = getComputedStyle(control, '::after')
        const width =
          after.position === 'absolute'
            ? box.width -
              Number.parseFloat(after.left) -
              Number.parseFloat(after.right)
            : box.width
        return !reachesVertically || width < 43.5
      })
      .map(
        (control) =>
          control.getAttribute('data-testid') ??
          control.getAttribute('aria-label') ??
          control.textContent?.trim() ??
          control.tagName,
      )

    return {
      headers: headers.length,
      title: {
        x: Math.round(titleBox.x),
        // Its middle: a rename control may make the title taller.
        y: Math.round(titleBox.y + titleBox.height / 2),
        fontSize: style.fontSize,
        fontWeight: style.fontWeight,
      },
      gapBelow: next
        ? Math.round(
            next.getBoundingClientRect().top -
              header.getBoundingClientRect().bottom,
          )
        : null,
      // A line of text beside the title or under it, not an action's own.
      paragraphs: [...header.querySelectorAll('p')]
        .filter(visible)
        .filter((p) => !p.closest('[data-testid="page-header-actions"]'))
        .length,
      back: backButton
        ? {
            x: Math.round(backButton.getBoundingClientRect().x),
            afterMenu:
              !menu ||
              !visible(menu) ||
              !!(position(menu, backButton) & Node.DOCUMENT_POSITION_FOLLOWING),
            beforeTitle: !!(
              position(backButton, h1) & Node.DOCUMENT_POSITION_FOLLOWING
            ),
          }
        : null,
      smallTargets,
    }
  })
}

for (const size of SIZES) {
  test(`every page has the same top bar on a ${size.name}`, async ({
    page,
    request,
  }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width: size.width, height: size.height })
    const ids = {
      song: await createSong(request),
      schedule: await createSchedule(request),
    }
    const titleSpots = new Map<string, string>()

    for (const pageCase of PAGES) {
      const path = pathOf(pageCase, ids)
      await page.goto(path)
      await page.waitForLoadState('networkidle')
      const header = page.locator('main [data-testid="page-header"]:visible')
      await expect(header, path).toHaveCount(1)
      await expect(header.getByTestId('page-title'), path).not.toBeEmpty()
      const facts = await measureHeader(page)

      expect.soft(facts.headers, `${path}: one bar`).toBe(1)
      expect.soft(facts.title.fontSize, `${path}: title size`).toBe('18px')
      expect.soft(facts.title.fontWeight, `${path}: title weight`).toBe('600')
      expect.soft(facts.paragraphs, `${path}: no line under the title`).toBe(0)
      if (facts.gapBelow !== null) {
        expect.soft(facts.gapBelow, `${path}: 16px to the content`).toBe(16)
      }

      const spot = `${facts.title.y}`
      const group = size.name === 'phone' ? 'all' : pageCase.group
      const xKey = `${group}:x`
      // The title's left edge moves only by the menu and the way back.
      if (!facts.back) {
        const known = titleSpots.get(xKey)
        if (known)
          expect.soft(`${facts.title.x}`, `${path}: title x`).toBe(known)
        else titleSpots.set(xKey, `${facts.title.x}`)
      }
      const knownY = titleSpots.get(group)
      if (knownY) expect.soft(spot, `${path}: title y`).toBe(knownY)
      else titleSpots.set(group, spot)

      const wantsBack =
        pageCase.back === 'always' ||
        (pageCase.back === 'phone' && size.name === ('phone' as Size))
      if (wantsBack) {
        expect.soft(facts.back, `${path}: way back`).not.toBeNull()
        expect.soft(facts.back?.afterMenu, `${path}: back after ☰`).toBe(true)
        expect
          .soft(facts.back?.beforeTitle, `${path}: back before title`)
          .toBe(true)
      } else {
        expect.soft(facts.back, `${path}: no way back`).toBeNull()
      }

      if (size.name === 'phone') {
        expect.soft(facts.smallTargets, `${path}: 44px taps`).toEqual([])
      }
    }
    await request.delete(`/api/songs/${ids.song}`)
    await request.delete(`/api/schedules/${ids.schedule}`)
  })
}

test('the phone opens Settings on its list, under the same bar', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/settings')
  const header = page.locator('main [data-testid="page-header"]:visible')
  await expect(header).toHaveCount(1)
  await expect(header.getByTestId('phone-menu-button')).toBeVisible()
  await expect(header.getByTestId('settings-back')).toHaveCount(0)
})
