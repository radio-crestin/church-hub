import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openMixingView } from './helpers/open-mixing-view'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * The Changes pane on the practice mixer (CH-280): Capture takes a snapshot that
 * shows on the track and in the browser, comparing it with now restores it as
 * one change you can undo; Mark puts a flag, and "Back to" it is one change
 * too; the lanes and the selected strip filter the log, and a row selects its
 * strip; Settings › Consoles keeps each console's backups.
 */

interface Scene {
  id: number
  origin: string
}

async function data<T>(
  response: Promise<import('@playwright/test').APIResponse>,
): Promise<T> {
  const res = await response
  expect(res.ok(), await res.text()).toBe(true)
  return (await res.json()).data as T
}

async function setLevels(
  request: APIRequestContext,
  levels: Record<number, number>,
) {
  await data(
    request.post('/api/mixing/apply', {
      data: {
        changes: Object.entries(levels).map(([n, value]) => ({
          target: { kind: 'channel', number: Number(n) },
          param: 'level',
          value,
        })),
      },
    }),
  )
}

async function level(request: APIRequestContext, number: number) {
  const state = await data<{ channels: { level: number }[] }>(
    request.get('/api/mixing/state'),
  )
  return state.channels[number - 1]?.level
}

async function newestChangeId(request: APIRequestContext): Promise<number> {
  const { changes } = await data<{ changes: { id: number }[] }>(
    request.get('/api/mixing/changes?limit=1'),
  )
  return changes[0]?.id ?? 0
}

/**
 * The practice mixer doesn't answer for `node` while `use` runs (its line is
 * out of its scene file), like a desk whose replies get lost.
 */
async function unanswered<T>(node: string, use: () => Promise<T>): Promise<T> {
  const file = join(dirname(TEST_DB_PATH), 'mixing', 'mock', 'practice.scn')
  const lines = readFileSync(file, 'utf8').split('\n')
  const line = lines.find((l) => l.startsWith(`${node} `))
  expect(line, node).toBeTruthy()
  writeFileSync(file, lines.filter((l) => l !== line).join('\n'))
  try {
    return await use()
  } finally {
    const now = readFileSync(file, 'utf8').split('\n')
    writeFileSync(file, [line, ...now].join('\n'))
  }
}

/** The Undo on the toast that says `message`. */
function toastUndo(page: Page, message: RegExp) {
  return page
    .getByText(message)
    .locator('..')
    .getByRole('button', { name: 'Undo', exact: true })
}

test.describe('Mixing: the Changes pane', () => {
  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test('Capture takes a snapshot; compared with now, Restore brings it back as one change you can undo', async ({
    page,
    request,
  }) => {
    await setLevels(request, { 10: -20 })
    const known = new Set(
      (
        await data<Scene[]>(request.get('/api/mixing/scenes?kind=snapshot'))
      ).map((scene) => scene.id),
    )
    // One more taken seconds before: its mark overlaps, and the newest is on top.
    await data(
      request.post('/api/mixing/scenes', { data: { name: 'Just before' } }),
    )
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-timeline-capture').click()
    let snapshot: Scene | undefined
    await expect
      .poll(async () => {
        const scenes = await data<Scene[]>(
          request.get('/api/mixing/scenes?kind=snapshot'),
        )
        snapshot = scenes.find((scene) => !known.has(scene.id))
        return snapshot?.origin
      })
      .toBe('capture')
    if (!snapshot) throw new Error('no snapshot')

    await setLevels(request, { 10: -6 })
    await page.getByTestId(`mixing-timeline-snapshot-${snapshot.id}`).click()
    const panel = page.getByTestId('mixing-compare')
    await expect(panel).toContainText('against now')
    await expect(panel.getByTestId('mixing-diff-row')).toHaveCount(1)
    // From the snapshot to now.
    await expect(panel.getByTestId('mixing-diff-row')).toContainText(
      /20\.0 dB → .6\.0 dB/,
    )

    await panel.getByTestId('mixing-compare-restore').click()
    await expect.poll(() => level(request, 10)).toBe(-20)
    await expect(panel.getByTestId('mixing-compare-count')).toHaveText(
      '0 differences',
    )
    await toastUndo(page, /^Restored /).click()
    await expect.poll(() => level(request, 10)).toBe(-6)

    // The same snapshot sits in the browser.
    await openMixingView(page, 'service')
    if (!(await page.getByTestId('mixing-pane-browser').isVisible())) {
      await page.getByTestId('mixing-pane-toggle-browser').click()
    }
    await expect(
      page
        .getByTestId('mixing-browser-snapshots')
        .getByTestId(`mixing-scene-${snapshot.id}`),
    ).toBeVisible()
  })

  test('a restore the mixer answers in part says what it left and keeps its Undo; a snapshot read in part says so', async ({
    page,
    request,
  }) => {
    await setLevels(request, { 12: -20 })
    const full = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'All read' } }),
    )
    await setLevels(request, { 12: -6 })
    await unanswered('/ch/12/eq/1', async () => {
      await page.goto('/mixing?view=mixer')
      await page.getByTestId(`mixing-timeline-snapshot-${full.id}`).click()
      const panel = page.getByTestId('mixing-compare')
      await panel.getByTestId('mixing-compare-restore').click()
      const toast =
        /^Restored All read: 1 change\. The mixer didn't answer for 1 setting; it stays as it is\.$/
      await expect(page.getByText(toast)).toBeVisible()
      expect(await level(request, 12)).toBe(-20)
      await toastUndo(page, toast).click()
      await expect.poll(() => level(request, 12)).toBe(-6)

      const partly = await data<Scene>(
        request.post('/api/mixing/scenes', { data: { name: 'Partly read' } }),
      )
      await openMixingView(page, 'service')
      if (!(await page.getByTestId('mixing-pane-browser').isVisible())) {
        await page.getByTestId('mixing-pane-toggle-browser').click()
      }
      const row = page
        .getByTestId('mixing-browser-snapshots')
        .getByTestId(`mixing-scene-${partly.id}`)
      await expect(row).toContainText("Some settings weren't read")
      await expect(
        page
          .getByTestId('mixing-browser-snapshots')
          .getByTestId(`mixing-scene-${full.id}`),
      ).not.toContainText("weren't read")
      await data(request.delete(`/api/mixing/scenes/${partly.id}`))
    })
    await data(request.delete(`/api/mixing/scenes/${full.id}`))
  })

  test('A/B in the browser: one snapshot set as A, Compare with A on another opens their differences in the Changes pane', async ({
    page,
    request,
  }) => {
    await setLevels(request, { 12: -9 })
    const a = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'Before sermon' } }),
    )
    await setLevels(request, { 12: -1 })
    const b = await data<Scene>(
      request.post('/api/mixing/scenes', { data: { name: 'After sermon' } }),
    )

    await page.goto('/mixing?view=service')
    await page.getByTestId('mixing-pane-toggle-browser').waitFor()
    if (!(await page.getByTestId('mixing-pane-browser').isVisible())) {
      await page.getByTestId('mixing-pane-toggle-browser').click()
    }
    const list = page.getByTestId('mixing-browser-snapshots')
    await list.getByTestId(`mixing-scene-${a.id}-menu`).click()
    await page.getByTestId(`mixing-scene-${a.id}-set-a`).click()
    await list.getByTestId(`mixing-scene-${b.id}-menu`).click()
    await page.getByTestId(`mixing-scene-${b.id}-compare-a`).click()

    const panel = page.getByTestId('mixing-compare')
    await expect(panel).toContainText('Before sermon against After sermon')
    await expect(panel.getByTestId('mixing-diff-row')).toHaveCount(1)
    await expect(panel.getByTestId('mixing-diff-row')).toContainText(
      /9\.0 dB → .1\.0 dB/,
    )
  })

  test('Mark puts a flag; renamed, "Back to" it is one change you can undo', async ({
    page,
    request,
  }) => {
    await setLevels(request, { 11: -18 })
    const known = new Set(
      (await data<{ id: number }[]>(request.get('/api/mixing/locators'))).map(
        (locator) => locator.id,
      ),
    )
    await page.goto('/mixing?view=mixer')
    await page.getByTestId('mixing-timeline-mark').click()
    let id = 0
    await expect
      .poll(async () => {
        const locators = await data<{ id: number }[]>(
          request.get('/api/mixing/locators'),
        )
        id = locators.find((locator) => !known.has(locator.id))?.id ?? 0
        return id
      })
      .toBeGreaterThan(0)
    await setLevels(request, { 11: -3 })

    const flag = page.getByTestId(`mixing-timeline-locator-${id}`)
    await flag.click()
    const panel = page.getByTestId('mixing-compare')
    await expect(panel.getByTestId('mixing-diff-row')).toContainText(
      /18\.0 dB → .3\.0 dB/,
    )
    await panel.getByTestId('mixing-locator-rename').click()
    await panel.getByTestId('mixing-locator-name').fill('Sermon')
    await panel.getByTestId('mixing-locator-name').press('Enter')
    await expect(flag).toHaveText('Sermon')
    await expect(panel.getByRole('heading')).toHaveText('Since Sermon')

    await panel.getByTestId('mixing-compare-back').click()
    await expect.poll(() => level(request, 11)).toBe(-18)
    await toastUndo(page, /^Back to .*\.$/).click()
    await expect.poll(() => level(request, 11)).toBe(-3)
  })

  test('the lanes and the selected strip filter the log; a row and a mark on the track pick theirs', async ({
    page,
    request,
  }) => {
    // A step from where each strip is: the practice mixer keeps its values
    // between runs, and a write that changes nothing isn't logged.
    const nudge = async (n: number) => {
      const now = Math.round((await level(request, n)) ?? -20)
      return now > -50 ? now - 1 : -40
    }
    const lastId = await newestChangeId(request)
    await setLevels(request, { 7: await nudge(7) })
    await setLevels(request, { 8: await nudge(8) })
    const { changes } = await data<{
      changes: { id: number; groupId: string }[]
    }>(request.get('/api/mixing/changes?limit=10'))
    const [eight, seven] = changes.filter((change) => change.id > lastId)
    if (!seven || !eight) throw new Error('the changes were not logged')

    await page.goto('/mixing?view=mixer')
    const rowSeven = page.getByTestId(`mixing-change-${seven.id}`)
    const rowEight = page.getByTestId(`mixing-change-${eight.id}`)
    await expect(rowSeven).toBeVisible()

    await page.getByTestId('mixing-timeline-lane-toggle-people').click()
    await expect(page.getByTestId('mixing-timeline-lane-people')).toHaveCount(0)
    await expect(rowSeven).toHaveCount(0)
    await page.getByTestId('mixing-timeline-lane-toggle-people').click()
    await expect(rowSeven).toBeVisible()

    await page.getByTestId(`mixing-change-${eight.id}-select`).click()
    await expect(rowEight).toHaveAttribute('data-selected', 'true')
    await page.getByTestId('mixing-timeline-only-selected').click()
    await expect(rowSeven).toHaveCount(0)
    await expect(rowEight).toBeVisible()

    await page.getByTestId(`mixing-timeline-group-${eight.groupId}`).click()
    await expect(
      page.locator(`[data-group-id="${eight.groupId}"]`),
    ).toHaveAttribute('data-focused', 'true')
  })

  test("Settings › Consoles keeps the console's backups: back up now, delete with Undo, compare with now", async ({
    page,
  }) => {
    await page.goto('/mixing?view=settings')
    const consoleRow = page.locator(
      '[data-testid^="mixing-saved-console-"][data-active="true"]',
    )
    await consoleRow.locator('[data-testid$="-backups"]').click()
    const list = consoleRow.locator('[data-testid$="-backup-list"]')
    const rows = list.locator('li[data-testid^="mixing-scene-"]')
    await expect(rows.first()).toBeVisible()
    const count = await rows.count()

    await list.locator('[data-testid$="-backup-list-take"]').click()
    await expect(rows).toHaveCount(count + 1)

    const newest = rows.first()
    // Made by hand among backups: a "Backup", not a "Snapshot".
    await expect(newest).toContainText(/Backup · /)
    const testId = await newest.getAttribute('data-testid')
    await page.getByTestId(`${testId}-menu`).click()
    await page.getByTestId(`${testId}-delete`).click()
    await expect(rows).toHaveCount(count)
    await toastUndo(page, /^Deleted /).click()
    await expect(rows).toHaveCount(count + 1)

    await rows.first().getByRole('button').first().click()
    await expect(page.getByTestId('mixing-pane-changes')).toBeVisible()
    await expect(page.getByTestId('mixing-compare')).toContainText(
      'against now',
    )
  })
})
