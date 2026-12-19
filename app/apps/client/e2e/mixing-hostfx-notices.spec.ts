import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Host FX's notices in Mixing › Stream (CH-295 review), on the practice
 * mixer and the fake audio engine: a slot whose installed plug-in the engine
 * skips while plug-ins are off says so, in English and Romanian; and when the
 * audio process dies the engine bar says the effects are starting again, until
 * they run.
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 1, name: 'Notice Chain' }
const SLOT_ID = 'notice-chain'
const PLUGIN = 'vst3:0123456789ABCDEF0123456789ABCDEF'

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function removeAll(request: APIRequestContext) {
  const status = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
  )
  for (const slot of status.slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

test.describe('Mixing: Host FX notices', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await removeAll(request)
    await tool(request, 'host_fx_routing_apply', SLOT)
    await tool(request, 'host_fx_add', { slotId: SLOT_ID, effect: 'plate' })
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    await request.post('/api/mixing/disconnect')
  })

  test('a slot says its plug-ins are skipped while they are off', async ({
    page,
    request,
  }) => {
    await tool(request, 'host_fx_settings', { pluginsAllowed: true })
    await tool(request, 'host_fx_add', { slotId: SLOT_ID, effect: PLUGIN })
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=stream')
    const notice = page.getByTestId(`hostfx-plugins-off-${SLOT_ID}`)
    await expect(page.getByTestId(`hostfx-slot-${SLOT_ID}`)).toBeVisible({
      timeout: 15_000,
    })
    await expect(notice).toHaveCount(0)

    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    await expect(notice).toHaveText(
      "Installed plug-ins are off on this computer: 1 effect in this chain doesn't run, the rest do.",
    )

    await setAppLanguage(page, 'ro')
    await page.reload()
    await expect(notice).toHaveText(
      'Pluginurile instalate sunt oprite pe acest calculator: un efect din lanț nu pornește, celelalte merg.',
      { timeout: 15_000 },
    )
  })

  test('the engine bar says the effects start again after the audio process died', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'en')
    await page.goto('/mixing?view=stream')
    await expect(page.getByTestId('hostfx-engine')).toHaveAttribute(
      'data-state',
      'running',
      { timeout: 15_000 },
    )
    const killed = await request.post('/api/mixing/test/hostfx-engine-exit', {
      data: { failRestarts: 1 },
    })
    expect(killed.ok()).toBe(true)
    const recovery = page.getByTestId('hostfx-engine-recovery')
    await expect(recovery).toContainText(
      'The audio process stopped: starting the effects again',
    )
    await expect(page.getByTestId('hostfx-engine')).toHaveAttribute(
      'data-state',
      'running',
      { timeout: 15_000 },
    )
    await expect(recovery).toHaveCount(0)
  })
})
