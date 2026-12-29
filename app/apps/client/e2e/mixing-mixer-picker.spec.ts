import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { selectAction } from './helpers/actions-menu'
import { setAppLanguage } from './helpers/app-language'
import { lastChangeId } from './helpers/change-rows'
import { setMixingPane } from './helpers/mixing-panes'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Which mixer Mixing shows and which configuration it is on (CH-324, CH-424),
 * on the practice mixer: the console and the virtual mixer switched both ways
 * with nothing written, Add mixer last in their list, configurations in a
 * selector of their own with a Default that is always there, switched after a
 * preview as one undoable change, a second console, and the tag that says
 * where each change went. At a desktop and a phone size.
 */

async function setLevel(
  request: APIRequestContext,
  number: number,
  value: number,
) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: [{ target: { kind: 'channel', number }, param: 'level', value }],
    },
  })
  expect(res.ok()).toBe(true)
}

async function levelOf(request: APIRequestContext, number: number) {
  const res = await request.get('/api/mixing/state')
  const { channels } = (await res.json()).data as {
    channels: { level: number }[]
  }
  return channels[number - 1]?.level as number
}

/** Other specs leave their consoles: here the list is as short as a church's. */
async function forgetConsoles(request: APIRequestContext) {
  expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
  const res = await request.get('/api/mixing/consoles')
  const { consoles } = (await res.json()).data as {
    consoles: { id: string }[]
  }
  for (const { id } of consoles) {
    const removed = await request.delete(`/api/mixing/consoles/${id}`)
    expect(removed.ok()).toBe(true)
  }
}

/** The console in use. */
async function activeConsoleId(request: APIRequestContext): Promise<string> {
  const res = await request.get('/api/mixing/mixers')
  const { data } = (await res.json()) as {
    data: { id: string; kind: string; active: boolean }[]
  }
  const active = data.find((m) => m.kind === 'console' && m.active)
  if (!active) throw new Error('no console in use')
  return active.id
}

async function openPicker(page: Page) {
  await page.getByTestId('mixing-console-badge').click()
  const picker = page.getByTestId('mixer-picker')
  await expect(picker).toBeVisible()
  return picker
}

async function openConfigurations(page: Page) {
  const panel = page.getByTestId('mixer-configurations')
  if (!(await panel.isVisible())) {
    // On a phone it is under ⋮.
    const isPhone = (page.viewportSize()?.width ?? 0) < 768
    if (isPhone) {
      await selectAction(
        page,
        'mixing-actions-menu',
        'mixing-menu-configuration',
      )
    } else await page.getByTestId('mixer-configuration').click()
  }
  await expect(panel).toBeVisible()
  return panel
}

async function saveNew(page: Page, name: string) {
  const panel = await openConfigurations(page)
  await panel.getByTestId('mixer-configs-console-add').click()
  await panel.getByTestId('mixer-configs-console-name').fill(name)
  await panel.getByTestId('mixer-configs-console-name-save').click()
  await expect(page.getByTestId('mixer-configuration-name')).toHaveText(name)
}

/** The tools a page only reads with; broadcast_ai_mixing says whether AI Mixing's setup can be copied. */
const READS = /\/(\w+_(get|status|effects|ai_mixing)|obs_sound|meters\/ticket)$/

/** What the page asks the server to do, from now on: everything but reading. */
function writesOf(page: Page): string[] {
  const writes: string[] = []
  page.on('request', (req) => {
    const path = new URL(req.url()).pathname
    if (
      req.method() !== 'GET' &&
      path.startsWith('/api/mixing/') &&
      !READS.test(path)
    ) {
      writes.push(`${req.method()} ${path}`)
    }
  })
  return writes
}

test.describe('Mixing: the mixer picker', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(({ request }) => forgetConsoles(request))

  test.beforeEach(async ({ page, request }) => {
    await setAppLanguage(page, 'en')
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
  })

  test.afterAll(async ({ request }) => {
    await resetPracticeMixer(request)
  })

  test('saves configurations, says when one is edited, and switches after a preview as one undo', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto('/mixing?view=mixer')
    await setLevel(request, 5, -10)
    await saveNew(page, 'Sunday service')
    await setLevel(request, 5, -30)
    await page.keyboard.press('Escape')
    await saveNew(page, 'Youth evening')
    await page.keyboard.press('Escape')

    // A move since: "edited", with Save and Back to it.
    await setLevel(request, 6, -25)
    await expect(page.getByTestId('mixer-configuration-name')).toContainText(
      'edited',
    )
    const list = await openConfigurations(page)
    const youth = list.locator('[data-on]')
    await expect(youth).toHaveAttribute('data-edited', 'true')
    await expect(youth).toContainText('edited · 1 change')

    // Switching shows what changes and where, then applies as one change.
    await list
      .locator('[data-testid$="-switch"]')
      .filter({ hasText: 'Sunday service' })
      .click()
    const preview = page.getByTestId('mixer-switch-preview')
    await expect(preview).toContainText('Switch to Sunday service?')
    await expect(preview).toContainText('on the console Practice mixer')
    await expect(preview.getByTestId('mixing-diff-row').first()).toBeVisible()
    await preview.getByRole('button', { name: 'Apply on the console' }).click()
    await expect.poll(() => levelOf(request, 5)).toBeCloseTo(-10, 0)
    await expect(page.getByTestId('mixer-configuration-name')).toHaveText(
      'Sunday service',
    )

    // The change log says where it went and why.
    await setMixingPane(page, 'changes', true)
    const group = page
      .getByTestId('mixing-change-group')
      .filter({ hasText: 'Switched to Sunday service' })
      .first()
    await group.getByRole('button').first().click()
    await expect(group.getByTestId('mixer-tag')).toHaveText('Console')
    await expect(group.getByTestId('mixer-tag')).toHaveAttribute(
      'data-mixer',
      'console',
    )
    await group.getByTestId('mixing-change-group-undo').click()
    await expect.poll(() => levelOf(request, 5)).toBeCloseTo(-30, 0)
  })

  test("a second console is picked from the list; the first one's changes wait for it", async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    const added = await request.post('/api/mixing/consoles', {
      data: { kind: 'practice', name: 'Youth room' },
    })
    const second = (await added.json()).data as { id: string }
    await setLevel(request, 7, -19)
    await setLevel(request, 7, -18)
    const madeHere = await lastChangeId(request)
    await page.goto('/mixing?view=mixer')
    const picker = await openPicker(page)
    await picker.getByTestId(`mixer-picker-console-${second.id}`).click()
    await expect(page.getByTestId('mixing-console-badge')).toContainText(
      'Youth room',
    )
    await expect(page.getByTestId('mixing-console-badge')).toHaveAttribute(
      'data-state',
      'connected',
    )
    // The first console's change: named, and no Undo while it isn't connected.
    await setMixingPane(page, 'changes', true)
    const elsewhere = page
      .getByTestId('mixing-change-group')
      .filter({ has: page.getByTestId(`mixing-change-${madeHere}`) })
    await elsewhere.getByTestId(`mixing-change-${madeHere}-select`).click()
    await expect(elsewhere).toContainText('Console · Practice mixer')
    await expect(elsewhere.getByRole('button', { name: /^Undo/ })).toHaveCount(
      0,
    )
  })

  test('on a phone both selectors are sheets from the bottom with rows big enough to tap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=mixer')
    const picker = await openPicker(page)
    const box = await picker.boundingBox()
    expect(box?.width).toBe(390)
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844)
    await page.keyboard.press('Escape')
    const panel = await openConfigurations(page)
    const add = panel.getByTestId('mixer-configs-console-add')
    expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await add.click()
    await panel.getByTestId('mixer-configs-console-name').fill('Rehearsal')
    await panel.getByTestId('mixer-configs-console-name-save').click()
    await expect(panel.locator('[data-on]')).toContainText('Rehearsal')
  })

  for (const screen of [
    { on: 'a computer', width: 1440, height: 900 },
    { on: 'a phone', width: 390, height: 844 },
  ]) {
    test(`one tap switches between the console and the virtual mixer, both ways, and writes nothing: on ${screen.on}`, async ({
      page,
      request,
    }) => {
      await page.setViewportSize(screen)
      await page.goto('/mixing')
      const shown = page.getByTestId('mixing-console-badge')
      // On a phone its name is the page's title, over the button.
      const isNamed = (name: string) =>
        expect(shown).toHaveAccessibleName(new RegExp(`^${name},`))
      const desk = page.getByTestId('mixing-desk')
      const stream = page.getByTestId('broadcast-view')
      await expect(desk).toBeVisible()
      await isNamed('Practice mixer')
      const consoleId = await activeConsoleId(request)
      const lastChange = await lastChangeId(request)
      const writes = writesOf(page)

      for (let round = 0; round < 3; round++) {
        const picker = await openPicker(page)
        const row = picker.getByTestId('mixer-picker-virtual-virtual')
        // Under its name, who hears it.
        await expect(row).toContainText('Off, not on the stream')
        await row.click()
        await expect(stream).toBeVisible()
        await expect(desk).toHaveCount(0)
        await isNamed('Virtual mixer')
        await expect(page).toHaveURL(/mixer=virtual/)

        await (await openPicker(page))
          .getByTestId(`mixer-picker-console-${consoleId}`)
          .click()
        await expect(desk).toBeVisible()
        await expect(stream).toHaveCount(0)
        await isNamed('Practice mixer')
      }

      // Left on the virtual mixer, Mixing opens on it again.
      await (await openPicker(page))
        .getByTestId('mixer-picker-virtual-virtual')
        .click()
      await expect(stream).toBeVisible()
      await page.goto('/mixing')
      await expect(stream).toBeVisible()
      await isNamed('Virtual mixer')
      expect(writes).toEqual([])
      expect(await lastChangeId(request)).toBe(lastChange)
    })

    test(`a tap in the selector opens that mixer’s faders, or where one is added, in one go: on ${screen.on}`, async ({
      page,
      request,
    }) => {
      const consoleRow = `mixer-picker-console-${await activeConsoleId(request)}`
      const desk = page.getByTestId('mixing-desk')
      const stream = page.getByTestId('broadcast-view')
      await page.setViewportSize(screen)
      await page.goto('/mixing?mixer=virtual')
      await expect(stream).toBeVisible()
      await (await openPicker(page)).getByTestId(consoleRow).click()
      await expect(desk).toBeVisible()
      await (await openPicker(page))
        .getByTestId('mixer-picker-virtual-virtual')
        .click()
      await expect(stream).toBeVisible()
      await (await openPicker(page)).getByTestId('mixing-add-mixer').click()
      await expect(page.getByTestId('add-mixer-window')).toBeInViewport()
    })

    test(`Add mixer is the last row of the selector, by touch or keyboard, and opens where one is added: on ${screen.on}`, async ({
      page,
    }) => {
      await page.setViewportSize(screen)
      await page.goto('/mixing')
      const add = page.getByTestId('mixing-add-mixer')
      const adding = page.getByTestId('add-mixer-window')
      await expect(page.getByTestId('mixing-console-badge')).toBeVisible()
      await expect(add).toHaveCount(0)
      const last = (await openPicker(page)).getByRole('button').last()
      await expect(last).toHaveText('Add mixer')
      await expect(add).toBeInViewport()
      if (screen.width < 768) {
        expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44)
      }
      await add.click()
      await expect(adding).toBeVisible()
      await expect(add).toHaveCount(0)

      await page.goto('/mixing')
      await expect(adding).toHaveCount(0)
      await page.getByTestId('mixing-console-badge').press('Enter')
      const rows = page.getByTestId('mixer-picker').getByRole('button')
      await expect(add).toBeVisible()
      for (let row = await rows.count(); row > 0; row--) {
        await page.keyboard.press('Tab')
      }
      await expect(add).toBeFocused()
      await page.keyboard.press('Enter')
      await expect(adding).toBeVisible()
    })
  }

  test('Default is always there: chosen at first, kept as it was, and what a deleted configuration leaves', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setLevel(request, 5, -12)
    await page.goto('/mixing?view=mixer')
    const name = page.getByTestId('mixer-configuration-name')
    await expect(name).toHaveText('Default')
    const panel = await openConfigurations(page)
    // No menu on it: it is not renamed or deleted.
    await expect(panel.getByTestId('mixer-config-0')).toBeVisible()
    await expect(panel.getByTestId('mixer-config-0-menu')).toHaveCount(0)

    await saveNew(page, 'Baptism')
    await setLevel(request, 5, -33)
    await openConfigurations(page)
    await panel.getByTestId('mixer-config-0-switch').click()
    // Nothing is written until the preview is applied.
    const preview = page.getByTestId('mixer-switch-preview')
    await expect(preview.getByTestId('mixing-diff-row').first()).toBeVisible()
    expect(await levelOf(request, 5)).toBeCloseTo(-33, 0)
    await preview.getByRole('button', { name: 'Apply on the console' }).click()
    await expect.poll(() => levelOf(request, 5)).toBeCloseTo(-12, 0)
    await expect(name).toHaveText('Default')
    // The list closes by itself once the switch is done.
    await expect(panel).toBeHidden()

    // Renamed, chosen, then deleted: the mixer is on Default, as it sounds now.
    const saved = (await openConfigurations(page))
      .locator('[data-testid^="mixer-config-"]:not([data-on])')
      .filter({ hasText: 'Baptism' })
      .first()
    const id = await saved.getAttribute('data-testid')
    await panel.getByTestId(`${id}-menu`).click()
    await page.getByTestId(`${id}-rename`).click()
    await panel.getByTestId(`${id}-name`).fill('Baptism 2')
    await panel.getByTestId(`${id}-name`).press('Enter')
    await expect(panel.getByTestId(`${id}-switch`)).toContainText('Baptism 2')
    await panel.getByTestId(`${id}-switch`).click()
    // Saved at the level Default has: nothing to apply, only to choose.
    await preview.getByRole('button', { name: 'Choose it' }).click()
    await expect(name).toHaveText('Baptism 2')
    await expect(panel).toBeHidden()
    const before = await lastChangeId(request)
    await openConfigurations(page)
    await panel.getByTestId(`${id}-menu`).click()
    await page.getByTestId(`${id}-delete`).click()
    await page
      .getByTestId('mixer-config-delete')
      .getByRole('button', { name: 'Delete' })
      .click()
    await expect(name).toHaveText('Default')
    // Changes says it was deleted, and nothing else changed.
    expect(await lastChangeId(request)).toBe(before + 1)
    expect(await levelOf(request, 5)).toBeCloseTo(-12, 0)
  })
})
