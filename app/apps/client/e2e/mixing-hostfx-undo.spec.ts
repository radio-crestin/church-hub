import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { setMixingPane } from './helpers/mixing-panes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX in Mixing › Changes (CH-295, for CH-325), on the practice mixer
 * and the fake audio engine: an effect's parameter an agent sets through
 * host_fx_set shows in Changes tagged "Virtual mixer", by the slot, the
 * effect and the parameter's own name, before → after in its unit; its Undo
 * puts the old value back. A bypass reads in Romanian too.
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 3, name: 'Changes Chain' }
const SLOT_ID = 'changes-chain'

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function decayOf(request: APIRequestContext): Promise<number> {
  const { slots } = await tool<{
    slots: { slotId: string; chain: { params: Record<string, number> }[] }[]
  }>(request, 'host_fx_slots')
  return slots.find((s) => s.slotId === SLOT_ID)?.chain[0]?.params
    .decay as number
}

async function newestChangeId(request: APIRequestContext): Promise<number> {
  const res = await request.get('/api/mixing/changes?limit=1&mixer=virtual')
  return ((await res.json()).data.changes[0]?.id as number) ?? 0
}

async function removeAll(request: APIRequestContext) {
  const { slots } = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
  )
  for (const slot of slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

test.describe('Mixing: Host FX in Changes', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await removeAll(request)
    await tool(request, 'host_fx_routing_apply', SLOT)
    await tool(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: 'plate',
      preset: 'Lead vocal',
    })
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
  })

  test('a parameter set through the tool shows on the virtual mixer, and its Undo puts the old value back', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'en')
    const was = await decayOf(request)
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 3.2 },
    })
    const changeId = await newestChangeId(request)

    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const row = page.getByTestId(`mixing-change-${changeId}`)
    await expect(row).toContainText('Changes Chain · Vocal Plate · Decay', {
      timeout: 15_000,
    })
    await expect(row).toContainText(`${was} → 3.2 s`)
    // Opened, the line says on which mixer.
    await page.getByTestId(`mixing-change-${changeId}-select`).click()
    const group = page.getByTestId('mixing-change-group').filter({ has: row })
    await expect(group.getByTestId('mixer-tag')).toHaveAttribute(
      'data-mixer',
      'virtual',
    )
    await expect(group.getByTestId('mixer-tag')).toHaveText('Virtual mixer')

    await page.getByTestId(`mixing-change-${changeId}-undo`).click()
    await expect.poll(() => decayOf(request)).toBe(was)
    await expect(row).toContainText('Undone')
  })

  test('a bypass reads in Romanian', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await setAppLanguage(page, 'ro')
    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      bypass: true,
    })
    const changeId = await newestChangeId(request)
    await page.goto('/mixing')
    await setMixingPane(page, 'changes', true)
    const row = page.getByTestId(`mixing-change-${changeId}`)
    await expect(row).toContainText('Changes Chain · Vocal Plate · Ocolire', {
      timeout: 15_000,
    })
    await expect(row).toContainText('Pornit → Ocolit')
    await page.getByTestId(`mixing-change-${changeId}-select`).click()
    await expect(
      page
        .getByTestId('mixing-change-group')
        .filter({ has: row })
        .getByTestId('mixer-tag'),
    ).toHaveText('Mixer virtual')
  })
})
