import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { startXr18Emulator } from '@church-hub/mixer-osc/testing'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { catalogKey } from '../src/features/mixing/hostfx/utils/catalogKey'

/**
 * Host FX effects (CH-295): the chain of effects a routed slot runs, on the
 * fake audio engine and the practice mixer. The built-in effects are listed
 * and found from the catalog without the engine; a routed slot takes a chain
 * of two (a preset, a position), a parameter and a bypass, runs only while
 * its console is connected, and loses one;
 * host_fx_slots shows the chain. A song's recall and a virtual mixer
 * configuration (CH-324) put chains back through the engine. Installed plug-ins are off until an
 * administrator allows them, and only an administrator scans (none are
 * installed on an e2e server). The voice isolator's download is the
 * administrator's too (stubbed: nothing is downloaded), installed only with
 * every file there and whole. The catalog's texts are in English and
 * Romanian. A viewer reads but never changes.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

const SLOT = { kind: 'insert', channel: 1, name: 'Vox Chain' }
const SLOT_ID = 'vox-chain'

interface ChainEffect {
  id: string
  effect: string
  name: string
  bypass: boolean
  params?: Record<string, number | string>
}

interface Slot {
  slotId: string
  running: boolean
  chain: ChainEffect[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  return (await res.json()).data as T
}

async function slots(request: APIRequestContext): Promise<Slot[]> {
  return (await tool<{ slots: Slot[] }>(request, 'host_fx_slots', {})).slots
}

async function chainOf(request: APIRequestContext): Promise<ChainEffect[]> {
  const slot = (await slots(request)).find((s) => s.slotId === SLOT_ID)
  expect(slot, 'the slot is saved').toBeTruthy()
  return (slot as Slot).chain
}

async function removeRouting(request: APIRequestContext): Promise<void> {
  const status = await tool<{ slots: { slotId: string }[] }>(
    request,
    'host_fx_routing_status',
    {},
  )
  for (const slot of status.slots) {
    await tool(request, 'host_fx_routing_remove', { slotId: slot.slotId })
  }
}

/** A request from this computer with no credentials: view rights only. */
function viewer() {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

test.describe('Mixing: Host FX effects on the fake engine', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await removeRouting(request)
  })

  test.afterAll(async ({ request }) => {
    await removeRouting(request)
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
  })

  test('lists the built-in effects and finds one for a situation', async () => {
    const view = await viewer()
    try {
      const listed = await tool<{
        effects: { id: string; category: string; presets: unknown[] }[]
        installed: { plugins: unknown[]; note?: string }
      }>(view, 'host_fx_effects', {})
      const ids = listed.effects.map((e) => e.id)
      expect(ids).toContain('plate')
      expect(ids).toContain('vocal-opto')
      expect(ids).not.toContain('gain')
      expect(ids).not.toContain('passthrough')
      expect(listed.installed.plugins).toEqual([])

      const voice = await tool<{ effects: { id: string }[] }>(
        view,
        'host_fx_effects',
        { category: 'voice' },
      )
      expect(voice.effects.map((e) => e.id).sort()).toEqual([
        'speech-denoise',
        'voice-isolator',
      ])

      const reverbs = await tool<{ effects: { category: string }[] }>(
        view,
        'host_fx_effects',
        { category: 'reverb' },
      )
      expect(reverbs.effects.length).toBeGreaterThan(0)
      expect(reverbs.effects.every((e) => e.category === 'reverb')).toBe(true)

      const found = await tool<{
        found: { id: string; preset: { name: string } | null }[]
      }>(view, 'host_fx_find', {
        situation: 'the singer is too sibilant',
      })
      expect(found.found[0]?.id).toMatch(/de-?b?ess/)
    } finally {
      await view.dispose()
    }
  })

  test('a routed slot takes a chain of two effects, in order', async ({
    request,
  }) => {
    await tool(request, 'host_fx_routing_apply', SLOT)
    const opto = await tool<{ effectId: string; slot: Slot }>(
      request,
      'host_fx_add',
      { slotId: SLOT_ID, effect: 'vocal-opto' },
    )
    expect(opto.effectId).toBe('vocal-opto')
    const plate = await tool<{ effectId: string; slot: Slot }>(
      request,
      'host_fx_add',
      { slotId: SLOT_ID, effect: 'Vocal Plate', preset: 'Ballad', position: 1 },
    )
    expect(plate.effectId).toBe('plate')
    expect(plate.slot.running).toBe(true)
    expect(plate.slot.chain.map((e) => e.id)).toEqual(['plate', 'vocal-opto'])
    expect(plate.slot.chain[0]?.params?.predelay).toBe(40)

    await tool(
      request,
      'host_fx_add',
      { slotId: SLOT_ID, effect: 'no-such-effect' },
      400,
    )
    await tool(
      request,
      'host_fx_add',
      { slotId: 'not-routed', effect: 'plate' },
      400,
    )
  })

  test('the engine plays through the audio interface mixing.setup chooses', async ({
    request,
  }) => {
    interface Settings {
      interface: {
        deviceId: string
        sampleRate: number | null
        bufferFrames: number | null
      }
    }
    const before = await tool<Settings>(request, 'host_fx_settings', {})
    expect(before.interface).toEqual({
      deviceId: '',
      sampleRate: null,
      bufferFrames: null,
    })

    const chosen = { deviceId: 'null', sampleRate: null, bufferFrames: 128 }
    const saved = await tool<Settings>(request, 'host_fx_settings', {
      interface: chosen,
    })
    expect(saved.interface).toEqual(chosen)
    // The running engine moved to it at once.
    const status = await tool<{
      engine: { device: { id: string; bufferFrames: number } | null }
    }>(request, 'host_fx_slots', {})
    expect(status.engine.device).toMatchObject({ id: 'null' })

    const view = await viewer()
    try {
      await tool(
        view,
        'host_fx_settings',
        { interface: { deviceId: '', sampleRate: null, bufferFrames: null } },
        403,
      )
    } finally {
      await view.dispose()
    }
    await tool(request, 'host_fx_settings', {
      interface: { deviceId: '', sampleRate: null, bufferFrames: null },
    })
  })

  test('sets a parameter and bypasses one effect', async ({ request }) => {
    const set = await tool<{ slot: Slot }>(request, 'host_fx_set', {
      slotId: SLOT_ID,
      effectId: 'plate',
      params: { decay: 2.4, lowCut: 99999 },
      bypass: true,
    })
    const plate = set.slot.chain.find((e) => e.id === 'plate')
    expect(plate?.params?.decay).toBe(2.4)
    // Kept in its range.
    expect(plate?.params?.lowCut).toBe(600)
    expect(plate?.bypass).toBe(true)

    const params = await tool<{ params: { id: string; value: number }[] }>(
      request,
      'host_fx_params',
      { slotId: SLOT_ID, effectId: 'plate', filter: 'decay' },
    )
    expect(params.params).toEqual([
      expect.objectContaining({ id: 'decay', value: 2.4 }),
    ])

    const presets = await tool<{ presets: { name: string }[] }>(
      request,
      'host_fx_presets',
      { slotId: SLOT_ID, effectId: 'plate' },
    )
    expect(presets.presets.map((p) => p.name)).toContain('Lead vocal')

    // Two effects: which one must be said.
    await tool(request, 'host_fx_set', { slotId: SLOT_ID, bypass: false }, 400)
    await tool(
      request,
      'host_fx_set',
      { slotId: SLOT_ID, effectId: 'plate', params: { nope: 1 } },
      400,
    )
  })

  test("each console's chains run while it is connected, and stop for another", async ({
    request,
  }) => {
    const running = async () =>
      (await slots(request)).find((s) => s.slotId === SLOT_ID)?.running
    expect(await running()).toBe(true)

    const emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    try {
      const other = await request.post('/api/mixing/connect', {
        data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
      })
      expect(other.status()).toBe(200)
      // Another console: the practice mixer's chain stops, so the engine runs nothing.
      await expect
        .poll(
          async () =>
            (
              await tool<{ engine: { state: string } }>(
                request,
                'host_fx_slots',
                {},
              )
            ).engine.state,
        )
        .toBe('stopped')
    } finally {
      const back = await request.post('/api/mixing/connect', {
        data: { kind: 'practice' },
      })
      expect((await back.json()).data.state).toBe('connected')
      await emulator.close()
    }
    // Back on the practice mixer, its saved chain runs again by itself.
    await expect.poll(running).toBe(true)
  })

  test('removing one effect keeps the rest and the routing', async ({
    request,
  }) => {
    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: 'plate',
    })
    const chain = await chainOf(request)
    expect(chain.map((e) => e.id)).toEqual(['vocal-opto'])
    const routing = await tool<{ slots: { slotId: string }[] }>(
      request,
      'host_fx_routing_status',
      {},
    )
    expect(routing.slots.map((s) => s.slotId)).toContain(SLOT_ID)

    // The only effect may be left unnamed.
    await tool(request, 'host_fx_set', { slotId: SLOT_ID, bypass: true })
    expect((await chainOf(request))[0]?.bypass).toBe(true)

    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: 'vocal-opto',
    })
    const slot = (await slots(request)).find((s) => s.slotId === SLOT_ID)
    expect(slot?.chain).toEqual([])
    expect(slot?.running).toBe(false)
  })

  test('installed plug-ins: off until an administrator allows them, then scanned only by one', async ({
    request,
  }) => {
    await tool(request, 'host_fx_settings', { pluginsAllowed: false })
    const off = await tool<{ allowed: boolean; plugins: unknown[] }>(
      request,
      'host_fx_plugins',
      {},
    )
    expect(off).toMatchObject({ allowed: false, plugins: [] })
    await tool(request, 'host_fx_plugins', { rescan: true }, 400)

    const view = await viewer()
    try {
      const read = await tool<{ canAllow: boolean }>(
        view,
        'host_fx_settings',
        {},
      )
      expect(read.canAllow).toBe(false)
      await tool(view, 'host_fx_settings', { pluginsAllowed: true }, 403)
      // Nor beside it, through the settings API: not even an administrator.
      const beside = await request.post('/api/settings/app_settings', {
        data: { key: 'mixing_hostfx', value: '{"pluginsAllowed":true}' },
      })
      expect(beside.status()).toBe(403)

      await tool(request, 'host_fx_settings', { pluginsAllowed: true })
      const listed = await tool<{
        allowed: boolean
        count: number
        scannedAt: string | null
      }>(view, 'host_fx_plugins', {})
      expect(listed).toMatchObject({ allowed: true, count: 0 })
      await tool(view, 'host_fx_plugins', { rescan: true }, 403)
    } finally {
      await view.dispose()
    }

    const scanned = await tool<{ count: number; scannedAt: string | null }>(
      request,
      'host_fx_plugins',
      { rescan: true },
    )
    expect(scanned.count).toBe(0)
    expect(scanned.scannedAt).not.toBeNull()
  })

  test("the voice isolator's files download only for an administrator", async ({
    request,
  }) => {
    const view = await viewer()
    try {
      const status = await tool<{ available: boolean }>(
        view,
        'host_fx_voice_isolator',
        {},
      )
      expect(status.available).toBe(true)
      await tool(view, 'host_fx_voice_isolator', { install: true }, 403)
    } finally {
      await view.dispose()
    }
    const installed = async () =>
      await tool<{
        installed: boolean
        installing: boolean
        modelPath?: string
        ortLibPath?: string
      }>(request, 'host_fx_voice_isolator', {})
    const install = async () => {
      await tool(request, 'host_fx_voice_isolator', { install: true })
      // The files are whole just before the install ends, and until it ends another one is ignored.
      await expect
        .poll(installed)
        .toMatchObject({ installed: true, installing: false })
      return installed()
    }
    const files = await install()
    if (!files.modelPath || !files.ortLibPath) throw new Error('No paths')

    // Installed needs every file whole: a damaged ONNX Runtime library (its pinned SHA-256 no longer matches) is not, and installing again puts it right.
    writeFileSync(files.ortLibPath, 'half a library')
    expect((await installed()).installed).toBe(false)
    expect((await install()).installed).toBe(true)
    // Nor is a missing model.
    rmSync(files.modelPath)
    expect((await installed()).installed).toBe(false)
    expect((await install()).installed).toBe(true)
  })

  test("the catalog's texts are in English and Romanian, the English as the engine writes it", () => {
    const read = (path: string) =>
      JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf-8'))
    const catalog: {
      id: string
      category: string
      description: string
      params: { id: string; name: string; help?: string; choices?: string[] }[]
      presets: { name: string; description: string }[]
    }[] = read(
      '../../server/src/service/mixing/hostfx/catalog/effects.json',
    ).filter((e: { category: string }) => e.category !== 'utility')
    const en = read('../src/i18n/locales/en/hostFxCatalog.json')
    const ro = read('../src/i18n/locales/ro/hostFxCatalog.json')
    const expected = Object.fromEntries(
      catalog.map((effect) => [
        effect.id,
        {
          description: effect.description,
          params: Object.fromEntries(
            effect.params.map((p) => [
              catalogKey.param(p.id),
              {
                name: p.name,
                ...(p.help && { help: p.help }),
                ...(p.choices?.length && { choices: p.choices }),
              },
            ]),
          ),
          presets: Object.fromEntries(
            effect.presets.map((p) => [
              catalogKey.preset(p.name),
              { name: p.name, description: p.description },
            ]),
          ),
        },
      ]),
    )
    expect(en).toEqual(expected)
    // i18next reads a dot as a level (and a colon as a namespace): no key may hold one, or its text is never found.
    const keys = (value: unknown): string[] =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.entries(value).flatMap(([k, v]) => [k, ...keys(v)])
        : []
    expect(keys(en).filter((k) => /[.:]/.test(k))).toEqual([])
    // Romanian says every one of them, with ș and ț (never ş, ţ).
    const shape = (value: unknown): unknown =>
      typeof value === 'string'
        ? value.trim() !== ''
        : Array.isArray(value)
          ? value.map(shape)
          : Object.fromEntries(
              Object.entries(value as object).map(([k, v]) => [k, shape(v)]),
            )
    expect(shape(ro)).toEqual(shape(en))
    expect(JSON.stringify(ro)).not.toMatch(/[şţŞŢ]/)
  })

  test('a song keeps its chains and gets them back', async ({ request }) => {
    const created = await request.post('/api/songs', {
      data: {
        title: 'Host FX song',
        slides: [{ content: 'Host FX verse', sortOrder: 0, label: 'V1' }],
      },
    })
    expect(created.ok()).toBe(true)
    const songId = (await created.json()).data.id as number

    await tool(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: 'plate',
      preset: 'Lead vocal',
    })
    // The slot is an insert: only sends are saved unless named.
    await tool(request, 'song_save_host_fx', { songId }, 400)
    const saved = await tool<{ slots: string[]; summary: string[] }>(
      request,
      'song_save_host_fx',
      { songId, slotIds: [SLOT_ID] },
    )
    expect(saved.slots).toEqual([SLOT_ID])
    expect(saved.summary[0]).toContain('Vocal Plate')

    await tool(request, 'host_fx_set', {
      slotId: SLOT_ID,
      params: { decay: 5 },
      bypass: true,
    })
    const view = await viewer()
    try {
      await tool(view, 'song_recall_host_fx', { songId }, 403)
      await tool(view, 'song_save_host_fx', { songId }, 403)
    } finally {
      await view.dispose()
    }
    const recalled = await tool<{ recalled: string[]; missing: string[] }>(
      request,
      'song_recall_host_fx',
      { songId },
    )
    expect(recalled).toMatchObject({ recalled: [SLOT_ID], missing: [] })
    const [plate] = await chainOf(request)
    expect(plate?.params?.decay).toBe(1.8)
    expect(plate?.bypass).toBe(false)

    await tool(request, 'song_save_host_fx', { songId, forget: true })
    await tool(request, 'song_recall_host_fx', { songId }, 400)
    await tool(request, 'host_fx_remove', {
      slotId: SLOT_ID,
      effectId: 'plate',
    })
  })

  test('a virtual mixer configuration puts the chains back, playing (CH-324)', async ({
    request,
  }) => {
    for (const effect of await chainOf(request)) {
      await tool(request, 'host_fx_remove', {
        slotId: SLOT_ID,
        effectId: effect.id,
      })
    }
    await tool(request, 'host_fx_add', {
      slotId: SLOT_ID,
      effect: 'plate',
      preset: 'Lead vocal',
    })
    const base = '/api/mixing/mixers/virtual/configurations'
    const res = await request.post(base, { data: { name: 'Host FX plate' } })
    expect(res.status(), await res.text()).toBe(201)
    const configId = (await res.json()).data.configuration.id as number
    try {
      await tool(request, 'host_fx_remove', {
        slotId: SLOT_ID,
        effectId: 'plate',
      })
      const emptied = (await slots(request)).find((s) => s.slotId === SLOT_ID)
      expect(emptied).toMatchObject({ running: false, chain: [] })

      const applied = await request.post(`${base}/${configId}/apply`, {
        data: {},
      })
      expect(applied.status(), await applied.text()).toBe(200)
      expect((await applied.json()).data).toMatchObject({
        sections: ['hostFx'],
        applied: 1,
      })
      const back = (await slots(request)).find((s) => s.slotId === SLOT_ID)
      expect(back?.chain.map((e) => e.id)).toEqual(['plate'])
      // Through the engine, as a song's recall: the chain plays again.
      expect(back?.running).toBe(true)
    } finally {
      await request.delete(`${base}/${configId}`)
      await tool(request, 'host_fx_remove', {
        slotId: SLOT_ID,
        effectId: 'plate',
      })
    }
  })

  test('a viewer reads the effects but never changes them', async ({
    request,
  }) => {
    await tool(request, 'host_fx_add', { slotId: SLOT_ID, effect: 'plate' })
    const view = await viewer()
    try {
      expect((await slots(view)).map((s) => s.slotId)).toContain(SLOT_ID)
      await tool(view, 'host_fx_params', { slotId: SLOT_ID })
      await tool(view, 'host_fx_presets', { slotId: SLOT_ID })
      await tool(view, 'host_fx_add', { slotId: SLOT_ID, effect: 'hall' }, 403)
      await tool(view, 'host_fx_set', { slotId: SLOT_ID, bypass: true }, 403)
      await tool(
        view,
        'host_fx_remove',
        { slotId: SLOT_ID, effectId: 'plate' },
        403,
      )
    } finally {
      await view.dispose()
    }
    // Removing the routing stops its effects too.
    await tool(request, 'host_fx_routing_remove', { slotId: SLOT_ID })
    expect(await slots(request)).toEqual([])
  })
})
