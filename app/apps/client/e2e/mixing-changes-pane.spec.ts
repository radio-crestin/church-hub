import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'
import { openMixerSettings } from './helpers/open-mixer-settings'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { signedInUser } from './helpers/signed-in-user'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * The Changes pane on the practice mixer (CH-280, CH-380): a short list of
 * changes with Undo, and two buttons. A snapshot and a marker go in the list,
 * and "Go back here" on either is one change you can undo; a line opens who
 * made it and selects its strip; a snapshot is compared from the browser;
 * Settings › Mixing › Devices keeps each console's backups.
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
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('the snapshot button keeps the mix in the list; Go back here brings it back as one change you can undo', async ({
    page,
    request,
  }) => {
    await setLevels(request, { 10: -20 })
    const known = new Set(
      (
        await data<Scene[]>(request.get('/api/mixing/scenes?kind=snapshot'))
      ).map((scene) => scene.id),
    )
    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    await page.getByTestId('mixing-changes-snapshot').click()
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
    const row = page.getByTestId(`mixing-log-snapshot-${snapshot.id}`)
    await expect(row).toContainText('Snapshot')
    await row.getByRole('button', { name: /^Go back to / }).click()
    await expect.poll(() => level(request, 10)).toBe(-20)
    await toastUndo(page, /^Restored /).click()
    await expect.poll(() => level(request, 10)).toBe(-6)

    // The same snapshot is under Snapshots, a press away.
    await page.getByTestId('mixing-changes-list-snapshots').click()
    const kept = page
      .getByTestId('mixing-snapshots')
      .getByTestId(`mixing-scene-${snapshot.id}`)
    await expect(kept).toBeVisible()

    // Compared with now from there: what differs, and Restore.
    await kept.getByRole('button').first().click()
    const panel = page.getByTestId('mixing-compare')
    await expect(panel).toContainText('against now')
    await expect(panel.getByTestId('mixing-diff-row')).toHaveCount(1)
    await expect(panel.getByTestId('mixing-diff-row')).toContainText(
      /20\.0 dB → .6\.0 dB/,
    )
    await panel.getByTestId('mixing-compare-restore').click()
    await expect.poll(() => level(request, 10)).toBe(-20)
    await expect(panel.getByTestId('mixing-compare-count')).toHaveText(
      '0 differences',
    )
    await panel.getByTestId('mixing-compare-close').click()
    await expect(panel).toHaveCount(0)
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
      await setMixingPane(page, 'changes', true)
      await page
        .getByTestId(`mixing-log-snapshot-${full.id}`)
        .getByTestId('mixing-log-go-back')
        .click()
      const toast =
        /^Restored All read: 1 change\. The mixer didn't answer for 1 setting; it stays as it is\.$/
      await expect(page.getByText(toast)).toBeVisible()
      expect(await level(request, 12)).toBe(-20)
      await toastUndo(page, toast).click()
      await expect.poll(() => level(request, 12)).toBe(-6)

      const partly = await data<Scene>(
        request.post('/api/mixing/scenes', { data: { name: 'Partly read' } }),
      )
      await page.getByTestId('mixing-changes-list-snapshots').click()
      const row = page
        .getByTestId('mixing-snapshots')
        .getByTestId(`mixing-scene-${partly.id}`)
      await expect(row).toContainText("Some settings weren't read")
      await expect(
        page
          .getByTestId('mixing-snapshots')
          .getByTestId(`mixing-scene-${full.id}`),
      ).not.toContainText("weren't read")
      await data(request.delete(`/api/mixing/scenes/${partly.id}`))
    })
    await data(request.delete(`/api/mixing/scenes/${full.id}`))
  })

  test('A/B in Snapshots: one snapshot set as A, Compare with A on another opens their differences in the Changes pane', async ({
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

    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    await page.getByTestId('mixing-changes-list-snapshots').click()
    const list = page.getByTestId('mixing-snapshots')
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

  test('the marker button puts a marker in the list, open to write its note; renamed, going back to it is one change you can undo; removed, it can come back', async ({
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
    await setMixingPane(page, 'changes', true)
    await page.getByTestId('mixing-changes-marker').click()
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

    const row = page.getByTestId(`mixing-log-marker-${id}`)
    await expect(row).toContainText(/Marker \d+/)
    // It opens with the focus on its note, written at once; the list shows it.
    const note = row.getByRole('textbox', { name: "The marker's note" })
    await expect(note).toBeFocused()
    await page.keyboard.type('The lectern mic rang')
    await page.keyboard.press('Enter')
    await expect(note).toHaveCount(0)
    await expect(row).toContainText('The lectern mic rang')

    await row.getByTestId(`mixing-log-marker-${id}-open`).click()
    // Escape leaves it as it was; leaving the field saves it.
    await note.fill('Something else')
    await note.press('Escape')
    await expect(row).toContainText('The lectern mic rang')
    await row.getByTestId(`mixing-log-marker-${id}-open`).click()
    await note.fill('The lectern mic rang twice')
    const name = row.getByRole('textbox', { name: 'Marker name' })
    await name.fill('Sermon')
    await name.press('Enter')
    await expect(row).toContainText('Sermon')
    await expect(row).toContainText('The lectern mic rang twice')
    await expect(name).toHaveCount(0)
    // Agents read it.
    const [newest] = await data<{ id: number; name: string; note: string }[]>(
      request.post('/api/mixing/tools/osc_list_markers', {
        data: { limit: 1 },
      }),
    )
    expect(newest).toMatchObject({
      id,
      name: 'Sermon',
      note: 'The lectern mic rang twice',
    })

    await row.getByRole('button', { name: 'Go back to Sermon' }).click()
    await expect.poll(() => level(request, 11)).toBe(-18)
    await toastUndo(page, /^Back to .*\.$/).click()
    await expect.poll(() => level(request, 11)).toBe(-3)

    await row.getByTestId(`mixing-log-marker-${id}-open`).click()
    await row.getByTestId(`mixing-log-marker-${id}-remove`).click()
    await expect(row).toHaveCount(0)
    await toastUndo(page, /^Removed Sermon\.$/).click()
    await expect(row).toContainText('The lectern mic rang twice')
  })

  test('the list is a line each: a tap opens who made it and selects its strip; no track, no filters, no explanation', async ({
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
    await setLevels(request, { 8: await nudge(8), 9: await nudge(9) })
    const { changes } = await data<{ changes: { id: number }[] }>(
      request.get('/api/mixing/changes?limit=10'),
    )
    const mine = changes.filter((change) => change.id > lastId)
    const seven = mine.at(-1)
    if (!seven || mine.length !== 3) throw new Error('not logged')

    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    const pane = page.getByTestId('mixing-pane-changes')
    // Its header is the title and Close; under it, what goes in the list, by
    // name. Undo and Redo are in the control bar, whichever panels are open.
    await expect(
      pane.getByRole('heading').locator('..').getByRole('button'),
    ).toHaveCount(1)
    await expect(
      pane
        .getByTestId('mixing-changes-marker')
        .locator('..')
        .getByRole('button'),
    ).toHaveText(['Snapshot', 'Marker'])
    await expect(
      page.getByTestId('mixing-control-bar').getByTestId('mixing-undo'),
    ).toBeVisible()
    await expect(pane.getByRole('group')).toHaveCount(0)
    await expect(pane.getByRole('combobox')).toHaveCount(0)

    // Two made together are one line, and open to a line each.
    const together = pane.getByTestId('mixing-change-group').first()
    await expect(together).toContainText('2 changes')
    await expect(together.getByTestId(/^mixing-change-\d+$/)).toHaveCount(0)
    await together.getByTestId('mixing-change-group-toggle').click()
    await expect(together.getByTestId(/^mixing-change-\d+$/)).toHaveCount(2)

    const one = pane.getByTestId(`mixing-change-${seven.id}`)
    await expect(one).toContainText(/Fader .*\d\.0 → .*\d\.0 dB/)
    await one.getByTestId(`mixing-change-${seven.id}-select`).click()
    await expect(one).toHaveAttribute('data-selected', 'true')
    await expect(one.locator('..')).toContainText('Super Admin')
  })

  test('a solo reads as one, by its channel, never as an address of the console', async ({
    page,
    request,
  }) => {
    for (const strip of ['ch/05', 'dca/3']) {
      await data(request.post('/api/mixing/listen', { data: { strip } }))
      await data(request.delete('/api/mixing/listen'))
    }
    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    const pane = page.getByTestId('mixing-pane-changes')
    await expect(pane).toContainText('Ch 5 solo')
    await expect(pane).toContainText(/Solo (Off|On)/)
    await expect(pane).not.toContainText('solosw')
  })

  test("Settings › Mixing › Devices keeps the console's backups: back up now, delete with Undo, compare with now", async ({
    page,
  }) => {
    await openMixerSettings(page)
    const list = page.getByTestId('mixer-backup-list')
    const rows = list.locator('li[data-testid^="mixing-scene-"]')
    await expect(rows.first()).toBeVisible()
    const count = await rows.count()

    await page.getByTestId('mixer-backup-list-take').click()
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
    await expect(page.getByTestId('mixing-compare')).toContainText(
      'against now',
    )
  })

  test('Undo passes over what someone else set up, for who may only mix', async ({
    page,
    request,
    baseURL,
  }) => {
    const token = await signedInUser(request, baseURL as string, [
      'mixing.view',
      'mixing.control',
    ])
    await setLevels(request, { 11: -20 })
    await setLevels(request, { 11: -6 })
    await data(
      request.post('/api/mixing/apply', {
        data: {
          changes: [
            {
              target: { kind: 'headamp', number: 6 },
              param: 'phantom',
              value: true,
            },
          ],
        },
      }),
    )
    const phantom = await newestChangeId(request)

    await page
      .context()
      .addCookies([{ name: 'user_auth', value: token, url: baseURL as string }])
    await page.goto('/mixing?view=mixer')
    await setMixingPane(page, 'changes', true)
    const row = page.getByTestId(`mixing-change-${phantom}`)
    await expect(row).toBeVisible()
    await expect(page.getByTestId(`mixing-change-${phantom}-undo`)).toHaveCount(
      0,
    )
    await page.getByTestId('mixing-undo').click()
    await expect.poll(() => level(request, 11)).toBe(-20)
  })
})
