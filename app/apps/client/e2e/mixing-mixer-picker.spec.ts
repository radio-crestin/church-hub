import {
  type APIRequestContext,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { lastChangeId } from './helpers/change-rows'
import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * The mixer picker (CH-324) on the practice mixer: the console and the
 * virtual mixer told apart, saved configurations switched after a preview as
 * one undoable change, "edited" once something moves, a second console, and
 * the tag that says where each change went. At a desktop and a phone size.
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

async function openPicker(page: Page) {
  await page.getByTestId('mixing-console-badge').click()
  const picker = page.getByTestId('mixer-picker')
  await expect(picker).toBeVisible()
  return picker
}

async function saveNew(page: Page, name: string) {
  const picker = await openPicker(page)
  await picker.getByTestId('mixer-configs-console-save-new').click()
  await picker.getByTestId('mixer-configs-console-name').fill(name)
  await picker.getByTestId('mixer-configs-console-name-save').click()
  await expect(page.getByTestId('mixer-picker-configuration')).toHaveText(name)
}

test.describe('Mixing: the mixer picker', () => {
  test.describe.configure({ mode: 'serial' })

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
    const picker = await openPicker(page)
    await expect(picker).toContainText('Consoles')
    await expect(picker).toContainText('Practice mixer')
    const virtual = picker.getByTestId('mixer-picker-virtual')
    await expect(virtual).toContainText('Virtual mixer')
    await expect(virtual).toContainText('From Practice mixer over USB')
    await page.keyboard.press('Escape')
    await expect(picker).toHaveCount(0)

    await setLevel(request, 5, -10)
    await saveNew(page, 'Sunday service')
    await setLevel(request, 5, -30)
    await page.keyboard.press('Escape')
    await saveNew(page, 'Youth evening')
    await page.keyboard.press('Escape')

    // A move since: "edited", with Save and Back to it.
    await setLevel(request, 6, -25)
    await expect(page.getByTestId('mixer-picker-configuration')).toContainText(
      'edited',
    )
    const list = (await openPicker(page)).getByTestId('mixer-configs-console')
    const youth = list.locator('[data-on]')
    await expect(youth).toHaveAttribute('data-edited', 'true')
    await expect(youth).toContainText('edited · 1 change')

    // Switching shows what changes and where, then applies as one change.
    await list.getByText('Sunday service').click()
    const preview = page.getByTestId('mixer-switch-preview')
    await expect(preview).toContainText('Switch to Sunday service?')
    await expect(preview).toContainText('on the console Practice mixer')
    await expect(preview.getByTestId('mixing-diff-row').first()).toBeVisible()
    await preview.getByRole('button', { name: 'Apply on the console' }).click()
    await expect.poll(() => levelOf(request, 5)).toBeCloseTo(-10, 0)
    await expect(page.getByTestId('mixer-picker-configuration')).toHaveText(
      'Sunday service',
    )

    // The change log says where it went and why.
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
    const elsewhere = page
      .getByTestId('mixing-change-group')
      .filter({ has: page.getByTestId(`mixing-change-${madeHere}`) })
    await elsewhere.getByTestId(`mixing-change-${madeHere}-select`).click()
    await expect(elsewhere).toContainText('Console · Practice mixer')
    await expect(elsewhere.getByRole('button', { name: /^Undo/ })).toHaveCount(
      0,
    )
  })

  test('on a phone the picker is a sheet from the bottom with rows big enough to tap', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/mixing?view=mixer')
    const picker = await openPicker(page)
    const box = await picker.boundingBox()
    expect(box?.width).toBe(390)
    expect(Math.round((box?.y ?? 0) + (box?.height ?? 0))).toBe(844)
    const add = picker.getByTestId('mixer-configs-console-save-new')
    expect((await add.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await add.click()
    await picker.getByTestId('mixer-configs-console-name').fill('Rehearsal')
    await picker.getByTestId('mixer-configs-console-name-save').click()
    await expect(
      picker.getByTestId('mixer-configs-console').getByText('Rehearsal'),
    ).toBeVisible()
  })
})
