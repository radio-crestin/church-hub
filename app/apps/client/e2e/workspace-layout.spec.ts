import { expect, test } from '@playwright/test'

import { selectAction } from './helpers/actions-menu'

/**
 * Each page's panels live in a Workspace: columns of panels the operator can
 * resize, stack and drag anywhere. Two things are persisted to `localStorage`,
 * and both are a personal, per-PC preference that is deliberately NOT synced
 * through the database — rearranging on one computer never changes another's:
 *
 *   - `workspace.<id>.layout`    — which panel sits in which column;
 *   - `workspace.<id>.sizes.*`   — how wide each column and how tall each row is.
 *
 * A panel is hidden by dragging its divider onto the edge, and shrinks to just
 * its header when its own collapse chevron is closed. Opening or shutting a
 * panel lays its whole column out again: shut panels keep their header and the
 * open ones share the rest (see workspace-panel-collapse.spec.ts).
 *
 * Move handles are not part of the ordinary page at all: hovering a panel
 * reveals nothing. The page menu's "Edit layout" row is the only way in — it
 * mounts exactly one handle per panel and opens a toolbar with the way back to
 * the default arrangement.
 */

const LAYOUT_KEY = 'workspace.song-detail.layout'

test.use({ viewport: { width: 1440, height: 900 } })

type Page = import('@playwright/test').Page

/** The stored arrangement, as a list of columns of panel ids. */
async function readArrangement(page: Page): Promise<string[][] | null> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    try {
      const parsed = JSON.parse(raw) as { columns: { panelIds: string[] }[] }
      return parsed.columns.map((column) => column.panelIds)
    } catch {
      return null
    }
  }, LAYOUT_KEY)
}

async function panelBox(page: Page, panelId: string) {
  const box = await page.getByTestId(`workspace-panel-${panelId}`).boundingBox()
  if (!box) throw new Error(`panel ${panelId} is not visible`)
  return box
}

/** Drags from one point to another with enough steps for dnd-kit to track it. */
async function dragTo(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 20 })
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
}

// These tests share the dev database/localStorage, so run them in order.
test.describe.configure({ mode: 'serial' })

test.describe('Workspace layout', () => {
  let songId: number

  test.beforeAll(async ({ request }) => {
    const response = await request.post('/api/songs', {
      data: {
        title: `E2E Workspace ${Date.now()}`,
        slides: [
          { content: 'First slide', sortOrder: 0 },
          { content: 'Second slide', sortOrder: 1 },
        ],
      },
    })
    expect(response.status()).toBe(201)
    const { data } = await response.json()
    songId = data.id
  })

  test.afterAll(async ({ request }) => {
    await request.delete(`/api/songs/${songId}`)
  })

  test.beforeEach(async ({ page }) => {
    // Reset once per test, not on every load — these tests reload the page to
    // prove the arrangement survives it.
    await page.addInitScript(() => {
      if (!window.sessionStorage.getItem('e2e-workspace-reset')) {
        for (const key of Object.keys(window.localStorage)) {
          if (key.startsWith('workspace.song-detail')) {
            window.localStorage.removeItem(key)
          }
        }
        window.sessionStorage.setItem('e2e-workspace-reset', '1')
      }
      // Marcaje expanded so its row has a real height to measure.
      window.localStorage.setItem('song-detail:bookmarks-open', 'true')
      window.localStorage.setItem('song-detail:versions-open', 'true')
      window.localStorage.setItem('song-editor-layout', 'normal')
    })
  })

  test('a panel dragged under another changes column and sticks; the toolbar puts the shipped arrangement back', async ({
    page,
  }) => {
    await test.step('a panel dragged under another one changes column, and the move sticks', async () => {
      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('workspace-panel-bookmarks')).toBeVisible({
        timeout: 15000,
      })

      // Handles only exist while the layout is being edited, so that is where
      // every move starts.
      await selectAction(page, 'song-actions-menu', 'workspace-edit-layout')
      await expect(page.getByTestId('workspace-edit-toolbar')).toBeVisible()

      const grip = await page
        .getByTestId('workspace-move-bookmarks')
        .boundingBox()
      if (!grip) throw new Error('no move handle on the Marcaje panel')

      // Drop it on the bottom half of the Slides panel — i.e. under the verses,
      // in the Slides column.
      const slides = await panelBox(page, 'slides')
      await dragTo(
        page,
        { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 },
        { x: slides.x + slides.width / 2, y: slides.y + slides.height * 0.8 },
      )

      await expect
        .poll(async () => (await readArrangement(page))?.[0], { timeout: 5000 })
        .toEqual(['slides', 'bookmarks'])

      await page.reload()
      await expect(page.getByTestId('workspace-panel-bookmarks')).toBeVisible({
        timeout: 15000,
      })
      // Still stacked under the verses rather than off in the right column.
      const slidesAfter = await panelBox(page, 'slides')
      const bookmarksAfter = await panelBox(page, 'bookmarks')
      expect(bookmarksAfter.y).toBeGreaterThan(slidesAfter.y)
      expect(Math.abs(bookmarksAfter.x - slidesAfter.x)).toBeLessThan(12)
    })
    await test.step('the toolbar puts the page back to the arrangement it ships with', async () => {
      // Arrive with a rearranged page, the way an operator who moved things last
      // week does.
      await page.addInitScript((key) => {
        window.localStorage.setItem(
          key,
          JSON.stringify({
            columns: [
              { id: 'col-1', panelIds: ['slides', 'bookmarks'] },
              { id: 'col-2', panelIds: ['control'] },
              { id: 'col-3', panelIds: ['schedules', 'versions'] },
            ],
          }),
        )
      }, LAYOUT_KEY)

      await page.goto(`/songs/${songId}`)
      await expect(page.getByTestId('workspace-panel-bookmarks')).toBeVisible({
        timeout: 15000,
      })
      const slides = await panelBox(page, 'slides')
      expect((await panelBox(page, 'bookmarks')).x).toBeLessThan(slides.x + 100)

      await selectAction(page, 'song-actions-menu', 'workspace-edit-layout')
      await page.getByTestId('workspace-reset-layout').click()

      // Marcaje is back in the right-hand column, and nothing is left stored.
      await expect
        .poll(async () => (await panelBox(page, 'bookmarks')).x, {
          timeout: 5000,
        })
        .toBeGreaterThan(slides.x + 100)
      expect(await readArrangement(page)).toBeNull()
      // Nothing left to undo, so the button says so.
      await expect(page.getByTestId('workspace-reset-layout')).toBeDisabled()
    })
  })
})
