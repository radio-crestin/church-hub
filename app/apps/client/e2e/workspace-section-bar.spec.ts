import { expect, type Page, test } from '@playwright/test'

/**
 * CH-482: a slim bar at the right of the Songs, song and Bible pages shows and
 * hides each section with one click. A hidden section leaves nothing on the
 * page, no folded header either, and the songs or slides get its room.
 */

const PAGES = [
  {
    workspace: 'songs-list',
    main: 'list',
    path: () => '/songs',
    sections: ['bookmarks', 'history', 'proposals', 'schedules'],
  },
  {
    workspace: 'song-detail',
    main: 'slides',
    path: () => `/songs/${songId}`,
    sections: [
      'bookmarks',
      'history',
      'proposals',
      'schedules',
      'music',
      'versions',
    ],
  },
  {
    workspace: 'bible',
    main: 'navigation',
    path: () => '/bible',
    sections: ['history', 'bookmarks', 'proposals', 'topics', 'programs'],
  },
]

let songId = 0

const bar = (page: Page) => page.getByTestId('workspace-section-bar')
const button = (page: Page, section: string) =>
  page.getByTestId(`workspace-section-${section}`)
const panel = (page: Page, id: string) =>
  page.getByTestId(`workspace-panel-${id}`)
const allSections = (page: Page) =>
  page.getByTestId('workspace-sections-toggle')

async function box(page: Page, testId: string) {
  const found = await page.getByTestId(testId).boundingBox()
  if (!found) throw new Error(`${testId} is not on the page`)
  return found
}

/** Which of the page's sections stand on it, and that the bar says the same. */
async function expectShown(page: Page, sections: string[], shown: string[]) {
  for (const section of sections) {
    const isShown = shown.includes(section)
    await expect(panel(page, section)).toHaveCount(isShown ? 1 : 0)
    await expect(button(page, section)).toHaveAttribute(
      'aria-pressed',
      String(isShown),
    )
  }
}

test.use({ viewport: { width: 1440, height: 900 } })

test.beforeAll(async ({ request }) => {
  const created = await request.post('/api/songs', {
    data: {
      title: `E2E Section bar ${Date.now()}`,
      slides: [{ content: 'First slide', sortOrder: 0 }],
    },
  })
  expect(created.status()).toBe(201)
  songId = (await created.json()).data.id
})

test.afterAll(async ({ request }) => {
  await request.delete(`/api/songs/${songId}`)
})

for (const { workspace, main, path, sections } of PAGES) {
  test(`${workspace}: each button shows and hides its own section, and hidden ones take no space`, async ({
    page,
  }) => {
    await page.goto(path())
    await expect(bar(page)).toBeVisible()

    await test.step('the bar stands beside the sections, under the page header', async () => {
      const own = await box(page, 'workspace-section-bar')
      const content = await box(page, `workspace-panel-${main}`)
      expect(Math.abs(own.y - content.y)).toBeLessThanOrEqual(1)
      expect(
        Math.abs(own.y + own.height - content.y - content.height),
      ).toBeLessThanOrEqual(1)
      const header = await page.getByRole('heading', { level: 1 }).boundingBox()
      expect(own.y).toBeGreaterThan(header!.y + header!.height)
    })

    await test.step('all hidden, nothing of them is left and the page takes their room', async () => {
      await allSections(page).click()
      await expectShown(page, sections, [])
      const last = await page
        .locator('[data-testid^="workspace-panel-"]')
        .last()
        .boundingBox()
      const own = await box(page, 'workspace-section-bar')
      expect(own.x - last!.x - last!.width).toBeLessThanOrEqual(12)
    })

    await test.step('one click shows a section, another hides it, and no other changes', async () => {
      for (const section of sections) {
        await button(page, section).click()
        await expectShown(page, sections, [section])
        await expect(panel(page, section)).toBeInViewport()
        await button(page, section).click()
        await expectShown(page, sections, [])
      }
    })

    await test.step('the device keeps them, and the last button brings the same ones back', async () => {
      const chosen = [sections[0], sections[sections.length - 1]]
      for (const section of chosen) await button(page, section).click()
      await expectShown(page, sections, chosen)
      await page.reload()
      await expectShown(page, sections, chosen)

      await allSections(page).click()
      await expectShown(page, sections, [])
      await page.reload()
      await allSections(page).click()
      await expectShown(page, sections, chosen)
    })

    await test.step('a section’s own hide button is the same as its button in the bar', async () => {
      for (const section of sections) {
        if (
          (await button(page, section).getAttribute('aria-pressed')) === 'false'
        )
          await button(page, section).click()
      }
      for (const section of sections) {
        await panel(page, section).locator('[data-testid$="-hide"]').click()
        await expect(panel(page, section)).toHaveCount(0)
        await expect(button(page, section)).toHaveAttribute(
          'aria-pressed',
          'false',
        )
      }
    })
  })
}

test('each button says the whole name of its section, written top to bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  for (const { path, sections } of PAGES) {
    await page.goto(path())
    for (const section of sections) {
      const name = await button(page, section).getAttribute('aria-label')
      const label = button(page, section).getByText(name!, { exact: true })
      await expect(label).toBeInViewport({ ratio: 1 })
      const { width, height, isCut } = await label.evaluate((element) => ({
        width: element.clientWidth,
        height: element.clientHeight,
        isCut: element.scrollHeight > element.clientHeight,
      }))
      expect(height, `${name} reads downwards`).toBeGreaterThan(width)
      expect(isCut, `${name} is cut`).toBe(false)
    }
  }
})

test.describe('on a small laptop', () => {
  test.use({ viewport: { width: 1366, height: 768 } })

  for (const { workspace, path, sections } of PAGES) {
    test(`${workspace}: a click puts its section in sight, however many are open`, async ({
      page,
    }) => {
      await page.goto(path())
      await expect(bar(page)).toBeVisible()
      await allSections(page).click()
      for (const section of sections) {
        await button(page, section).click()
        // Not just its header.
        await expect(panel(page, section)).toBeInViewport({ ratio: 0.9 })
      }
    })
  }
})

test('a section under the preview goes with it, and its button brings both back', async ({
  page,
}) => {
  await page.goto(`/songs/${songId}`)
  await expect(panel(page, 'versions')).toBeInViewport()
  const preview = page.getByTestId('workspace-preview-column-toggle')
  await preview.click()
  await expect(button(page, 'versions')).toHaveAttribute(
    'aria-pressed',
    'false',
  )
  await button(page, 'versions').click()
  await expect(button(page, 'versions')).toHaveAttribute('aria-pressed', 'true')
  await expect
    .poll(async () => (await box(page, 'workspace-panel-versions')).width)
    .toBeGreaterThan(200)
})

test('what a device had folded or hidden before the bar stays hidden', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window.sessionStorage.getItem('e2e-before-the-bar')) return
    window.sessionStorage.setItem('e2e-before-the-bar', '1')
    // The Bible with its history folded; the songs with their column hidden.
    window.localStorage.setItem('bible:history-open', 'false')
    window.localStorage.setItem('bible:bookmarks-open', 'true')
    window.localStorage.setItem(
      'react-resizable-panels:workspace.songs-list.sizes.columns:col-1:col-2',
      JSON.stringify({ 'col-1': 100, 'col-2': 0 }),
    )
  })
  await page.goto('/bible')
  await expect(panel(page, 'bookmarks')).toBeVisible()
  await expect(panel(page, 'history')).toHaveCount(0)

  await page.goto('/songs')
  await expect(panel(page, 'list')).toBeVisible()
  await expectShown(page, PAGES[0].sections, [])
  // Shown again, the column is as wide as a new device's.
  await button(page, 'bookmarks').click()
  expect((await box(page, 'workspace-panel-bookmarks')).width).toBeGreaterThan(
    250,
  )
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } })

  test('there is no bar: every section is a tab, whatever the computer hid', async ({
    page,
  }) => {
    await page.addInitScript(() =>
      window.localStorage.setItem('songs-list:history-open', 'false'),
    )
    await page.goto('/songs')
    await page.getByTestId('workspace-tab-history').click()
    await expect(page.getByTestId('songs-shown-panel')).toBeVisible()
    await expect(bar(page)).toHaveCount(0)
    await expect(page.getByTestId('songs-shown-hide')).toHaveCount(0)
  })
})
