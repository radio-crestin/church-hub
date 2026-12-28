import {
  type APIRequestContext,
  type Browser,
  expect,
  type Page,
  test,
} from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { openStrip } from './helpers/mixing-panes'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The effects on this computer (CH-295) on the practice mixer and the fake
 * audio engine: a send slot added from the panel of the bus that feeds it (the
 * changes shown before they apply), its chain, an effect chosen for it, every
 * slot in Settings › Mixing › Effects, a knob
 * set by typing a value, bypass, measuring latency (and the engine's reason
 * when the ping fails), the lost-routing banner and re-applying,
 * the Romanian UI saying the catalog, a refused apply and the engine's
 * messages in Romanian, and a viewer who sees it all but changes nothing.
 */

test.describe.configure({ mode: 'serial' })

const SLOT = 'vocal-plate'

interface ChainEffect {
  id: string
  bypass: boolean
  params: Record<string, number>
}

interface SlotStatus {
  slotId: string
  state: 'ok' | 'lost' | 'unknown'
  chain: ChainEffect[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function slots(request: APIRequestContext): Promise<SlotStatus[]> {
  return (
    await tool<{ slots: SlotStatus[] }>(request, 'host_fx_routing_status')
  ).slots
}

async function removeAll(request: APIRequestContext) {
  for (const slot of await slots(request)) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

/** A browser signed in as a new user with only these permissions. */
async function pageAs(
  browser: Browser,
  page: Page,
  request: APIRequestContext,
  permissions: string[],
): Promise<Page> {
  const created = await request.post('/api/users', {
    data: { name: `E2E Host FX ${Date.now()}`, permissions },
  })
  expect(created.ok()).toBe(true)
  const token = (await created.json()).data.token as string
  const state = await page.context().storageState()
  const context = await browser.newContext({
    storageState: {
      ...state,
      cookies: state.cookies.map((cookie) =>
        cookie.name === 'user_auth' ? { ...cookie, value: token } : cookie,
      ),
    },
  })
  const userPage = await context.newPage()
  await setAppLanguage(userPage, 'en')
  return userPage
}

test.describe('Mixing: the effects on this computer', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await removeAll(request)
  })

  test.afterAll(async ({ request }) => {
    await removeAll(request)
    await request.post('/api/mixing/disconnect')
  })

  test.beforeEach(async ({ page }) => {
    await setAppLanguage(page, 'en')
  })

  test('a send slot is added from its bus’s panel, takes an effect there, and is in Settings with the others', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/effects')
    await expect(page.getByTestId('hostfx-empty')).toBeVisible({
      timeout: 15_000,
    })
    await page.goto('/mixing')
    await openStrip(page, 'bus/05')
    await page.getByTestId('mixing-detail-hostfx-add').click()
    const dialog = page.getByTestId('hostfx-add-dialog')
    // It starts from the bus it was asked on.
    await expect(dialog.getByTestId('hostfx-add-source')).toHaveValue('bus:5')
    await dialog.getByTestId('hostfx-add-return').selectOption('31')
    await dialog.getByTestId('hostfx-add-name').fill('Vocal Plate')
    await dialog.getByTestId('hostfx-add-review').click()
    // Every value that changes is shown, in words, before anything is written.
    await expect(
      dialog.getByTestId('hostfx-routing-change').first(),
    ).toBeVisible()
    await expect(dialog.getByTestId('hostfx-routing-changes')).toContainText(
      'Ch 31 is named "Vocal Plate"',
    )
    expect(await slots(request)).toEqual([])
    await dialog.getByTestId('hostfx-add-apply').click()
    await expect(dialog).toHaveCount(0)

    const slot = page.getByTestId(`hostfx-slot-${SLOT}`)
    await expect(slot.getByTestId('hostfx-slot-name')).toHaveText('Vocal Plate')
    await expect(slot.getByTestId('hostfx-slot-route')).toContainText('Bus 5')
    await expect(slot.getByTestId('hostfx-slot-route')).toContainText(
      'returns on Ch 31–32',
    )
    expect((await slots(request))[0]?.state).toBe('ok')

    await page.getByTestId(`hostfx-add-to-${SLOT}`).click()
    await page
      .getByTestId('hostfx-browser')
      .getByTestId('hostfx-browser-plate')
      .click()
    await expect(page.getByTestId('hostfx-browser')).toHaveCount(0)
    const effect = page.getByTestId(`hostfx-effect-${SLOT}-plate`)
    await expect(effect).toBeVisible()
    expect((await slots(request))[0]?.chain.map((e) => e.id)).toEqual(['plate'])

    // Another channel's panel has none of it; Settings lists every one.
    await openStrip(page, 'ch/01')
    await expect(page.getByTestId('mixing-detail')).toHaveAttribute(
      'data-target',
      'channel:1',
    )
    await expect(slot).toHaveCount(0)
    await page.goto('/settings/mixing/effects')
    await expect(effect).toBeVisible()
  })

  test('the plan reads in the app language, never in keys or English', async ({
    page,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/mixing/effects')
    await expect(page.getByTestId('hostfx-engine')).not.toContainText('samples')
    await page.getByTestId('hostfx-add-slot').click()
    const dialog = page.getByTestId('hostfx-add-dialog')
    await dialog.getByTestId('hostfx-add-source').selectOption('bus:6')
    await dialog.getByTestId('hostfx-add-return').selectOption('29')
    await dialog.getByTestId('hostfx-add-name').fill('Plate')
    await dialog.getByTestId('hostfx-add-review').click()
    const changes = dialog.getByTestId('hostfx-routing-changes')
    await expect(changes).toContainText('Canalul 29 se numește „Plate”')
    await expect(changes).not.toContainText(/plan\.|is named|carries/)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })

  test('in Romanian, an effect, a refused apply and the engine say it all in Romanian', async ({
    page,
    request,
  }) => {
    await setAppLanguage(page, 'ro')
    await page.goto('/settings/mixing/effects')
    // The catalog's description and a knob's help, from the app's texts: the server keeps English for agents.
    const info = page.getByRole('tooltip')
    await page.getByTestId(`hostfx-add-to-${SLOT}`).click()
    await page.getByTestId('hostfx-browser-plate').hover()
    await expect(info).toContainText('Reverb plate Dattorro: dens, lin')
    await expect(info).not.toContainText('smooth')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('hostfx-browser')).toHaveCount(0)
    await page
      .getByTestId(`hostfx-effect-${SLOT}-plate-decay`)
      .getByRole('slider')
      .hover()
    await expect(info).toContainText('Durata reverbului')

    // The plan the person reviewed goes stale (another slot takes its return meanwhile): the server refuses, in Romanian.
    let reviewed: unknown
    await page.route(
      '**/api/mixing/tools/host_fx_routing_plan',
      async (route) => {
        if (reviewed) return route.fulfill({ json: reviewed })
        const response = await route.fetch()
        reviewed = await response.json()
        return route.fulfill({ response })
      },
    )
    await page.getByTestId('hostfx-add-slot').click()
    const dialog = page.getByTestId('hostfx-add-dialog')
    await dialog.getByTestId('hostfx-add-source').selectOption('bus:6')
    await dialog.getByTestId('hostfx-add-return').selectOption('29')
    await dialog.getByTestId('hostfx-add-name').fill('Plate')
    await dialog.getByTestId('hostfx-add-review').click()
    await expect(
      dialog.getByTestId('hostfx-routing-change').first(),
    ).toBeVisible()
    await tool(request, 'host_fx_routing_apply', {
      kind: 'send',
      bus: 4,
      returnTo: 29,
      stereo: true,
      name: 'Other',
    })
    await dialog.getByTestId('hostfx-add-apply').click()
    await expect(dialog.getByTestId('hostfx-add-error')).toHaveText(
      'Nu s-a aplicat: ar strica altă rutare. Verifică din nou modificările ca să vezi ce.',
    )
    await page.unroute('**/api/mixing/tools/host_fx_routing_plan')
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await tool(request, 'host_fx_routing_remove', { slotId: 'other' })

    // The audio engine's own words (English, from the audio process), said in Romanian.
    await page.route('**/api/mixing/tools/host_fx_slots', async (route) => {
      const response = await route.fetch()
      const body = await response.json()
      body.data.engine = {
        ...body.data.engine,
        state: 'error',
        message: 'No audio device X32 USB',
      }
      body.data.slots = body.data.slots.map((slot: object) => ({
        ...slot,
        problem: 'Uses USB 40 but the device has 32 in / 32 out',
        faulted: ['plate'],
      }))
      return route.fulfill({ response, json: body })
    })
    await page.reload()
    await expect(page.getByTestId('hostfx-engine-message')).toHaveText(
      'Interfața audio X32 USB nu e conectată.',
    )
    await expect(page.getByTestId(`hostfx-problem-${SLOT}`)).toHaveText(
      'Slotul folosește USB 40, dar interfața audio are 32 intrări și 32 ieșiri.',
    )
    // An effect the engine silenced and reset after a NaN (fx.effectFault).
    await expect(page.getByTestId(`hostfx-faulted-${SLOT}`)).toHaveText(
      'Sunetul unui efect s-a stricat (o valoare greșită): motorul l-a oprit o clipă și l-a pornit din nou. Dacă se repetă, scoate efectul.',
    )
    await page.unroute('**/api/mixing/tools/host_fx_slots')
    await page.route('**/api/mixing/tools/host_fx_ping_routing', (route) =>
      route.request().postDataJSON().action === 'run'
        ? route.fulfill({
            status: 409,
            json: {
              error:
                "The ping didn't come back: loop the slot's USB return back to its USB send on the console and try again",
              source: 'audio',
            },
          })
        : route.fallback(),
    )
    await page.reload()
    await page.getByTestId(`hostfx-measure-${SLOT}`).click()
    const measure = page.getByTestId('hostfx-measure-dialog')
    await measure.getByTestId('hostfx-measure-run').click()
    await expect(measure.getByRole('alert')).toHaveText(
      'Pingul nu s-a întors: buclează pe mixer returul USB al slotului înapoi în sendul lui USB și încearcă din nou.',
    )
    await page.unroute('**/api/mixing/tools/host_fx_ping_routing')
  })

  test('a knob takes a typed value, and the effect bypasses', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/effects')
    const effect = page.getByTestId(`hostfx-effect-${SLOT}-plate`)
    const decay = effect.getByTestId(`hostfx-effect-${SLOT}-plate-decay`)
    await decay.getByRole('button', { name: /Plate Decay/ }).click()
    await page.getByTestId('mixing-type-in').fill('2.5')
    await page.getByTestId('mixing-type-in').press('Enter')
    await expect(decay.getByRole('slider')).toHaveAttribute(
      'aria-valuenow',
      '2.5',
    )
    await expect
      .poll(async () => (await slots(request))[0]?.chain[0]?.params.decay)
      .toBe(2.5)

    await effect.getByTestId(`hostfx-effect-${SLOT}-plate-bypass`).click()
    await expect(effect).toHaveAttribute('data-bypass', 'true')
    await expect
      .poll(async () => (await slots(request))[0]?.chain[0]?.bypass)
      .toBe(true)
  })

  test('the audio interface settings choose the card and buffer the effects play through', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/effects')
    const card = page.getByTestId('hostfx-interface-settings')
    // Automatic (the console's USB) until someone chooses.
    await expect(card.getByTestId('hostfx-interface-card')).toHaveValue('')
    await card.getByTestId('hostfx-interface-buffer').selectOption('128')
    await card.getByTestId('hostfx-interface-save').click()
    await expect(card.getByTestId('hostfx-interface-save')).toBeDisabled()
    const saved = await tool<{ interface: { bufferFrames: number | null } }>(
      request,
      'host_fx_settings',
    )
    expect(saved.interface.bufferFrames).toBe(128)

    await page.reload()
    await expect(card.getByTestId('hostfx-interface-buffer')).toHaveValue('128')
    await card.getByTestId('hostfx-interface-buffer').selectOption('64')
    await card.getByTestId('hostfx-interface-save').click()
    await expect(card.getByTestId('hostfx-interface-save')).toBeDisabled()
  })

  test('measuring latency shows the round trip, and a ping that does not come back says why', async ({
    page,
  }) => {
    await page.goto('/settings/mixing/effects')
    await page.getByTestId(`hostfx-measure-${SLOT}`).click()
    const dialog = page.getByTestId('hostfx-measure-dialog')
    await dialog.getByTestId('hostfx-measure-run').click()
    // The fake engine's round trip.
    await expect(dialog.getByTestId('hostfx-measure-result')).toContainText(
      '4.1',
    )
    await dialog.getByRole('button', { name: 'Done' }).click()
    await expect(dialog).toHaveCount(0)

    // A console that doesn't loop the return back: the engine says what to do, not "the mixer isn't answering".
    const reason =
      "The ping didn't come back: loop the slot's USB return back to its USB send on the console and try again"
    await page.route('**/api/mixing/tools/host_fx_ping_routing', (route) =>
      route.request().postDataJSON().action === 'run'
        ? route.fulfill({
            status: 409,
            json: { error: reason, source: 'audio' },
          })
        : route.fallback(),
    )
    await page.getByTestId(`hostfx-measure-${SLOT}`).click()
    await dialog.getByTestId('hostfx-measure-run').click()
    await expect(dialog.getByRole('alert')).toHaveText(reason)
    await page.unroute('**/api/mixing/tools/host_fx_ping_routing')
  })

  test('the console losing the routing shows a banner, and re-applying puts it back', async ({
    page,
    request,
  }) => {
    await page.goto('/settings/mixing/effects')
    await expect(page.getByTestId(`hostfx-slot-${SLOT}`)).toHaveAttribute(
      'data-state',
      'ok',
    )
    // A scene load (here: someone in the app) puts the return block back on its inputs.
    const res = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          {
            target: { kind: 'console' },
            param: '/config/routing/IN/25-32',
            value: 'AN25-32',
          },
        ],
      },
    })
    expect(res.status(), await res.text()).toBe(200)

    const banner = page.getByTestId(`hostfx-lost-${SLOT}`)
    await expect(banner).toBeVisible()
    await page.getByTestId(`hostfx-reapply-${SLOT}`).click()
    const dialog = page.getByTestId('hostfx-reapply-dialog')
    await expect(
      dialog.getByTestId('hostfx-routing-change').first(),
    ).toBeVisible()
    await dialog.getByTestId('hostfx-reapply-apply').click()
    await expect(dialog).toHaveCount(0)
    await expect(banner).toHaveCount(0)
    expect((await slots(request))[0]?.state).toBe('ok')
  })

  test('a viewer sees the slots and effects but no control that changes them', async ({
    browser,
    page,
    request,
  }) => {
    const viewer = await pageAs(browser, page, request, ['mixing.view'])
    await viewer.goto('/mixing')
    await openStrip(viewer, 'bus/05')
    const slot = viewer.getByTestId(`hostfx-slot-${SLOT}`)
    await expect(slot.getByTestId(`hostfx-effect-${SLOT}-plate`)).toBeVisible({
      timeout: 15_000,
    })
    await expect(viewer.getByTestId('mixing-detail-hostfx-add')).toHaveCount(0)
    await expect(viewer.getByTestId(`hostfx-measure-${SLOT}`)).toHaveCount(0)
    await expect(viewer.getByTestId(`hostfx-add-to-${SLOT}`)).toHaveCount(0)
    await expect(
      slot.getByTestId(`hostfx-effect-${SLOT}-plate-bypass`),
    ).toBeDisabled()
    await expect(
      slot.getByTestId(`hostfx-effect-${SLOT}-plate-decay`).getByRole('slider'),
    ).toHaveAttribute('aria-disabled', 'true')
    await viewer.context().close()
  })
})
