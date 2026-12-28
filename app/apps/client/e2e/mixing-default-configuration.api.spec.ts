import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A mixer's default configuration keeps its own sound whatever goes wrong
 * around it (CH-424): a switch the console stops answering midway, two
 * people switching at once, and a delete by its scene's number. An XR18
 * emulator is the console, so a write can go unanswered.
 */

const CHANNELS = [1, 2, 3, 4, 5, 6, 7, 8]

async function data<T>(
  request: APIRequestContext,
  method: 'get' | 'post' | 'delete',
  path: string,
  body: object = {},
): Promise<T> {
  const res = await request[method](
    `/api/mixing/${path}`,
    method === 'post' ? { data: body } : {},
  )
  expect(res.ok(), `${path}: ${await res.text()}`).toBe(true)
  return (await res.json()).data as T
}

const setAll = (request: APIRequestContext, value: number) =>
  data(request, 'post', 'apply', {
    changes: CHANNELS.map((number) => ({
      target: { kind: 'channel', number },
      param: 'level',
      value,
    })),
  })

const activeMixer = async (request: APIRequestContext) =>
  (
    await data<
      {
        id: string
        active: boolean
        activeConfigId: number
        editedSince: number
      }[]
    >(request, 'get', 'mixers')
  ).find((mixer) => mixer.active)!

test.describe('Mixing: the default configuration keeps its sound (XR18 emulator)', () => {
  test.describe.configure({ mode: 'serial' })

  let emulator: Xr18Emulator
  let base: string
  let mixerId: string
  let quiet: number
  let low: number

  /** The channels' levels, as the console itself holds them. */
  const levels = () =>
    CHANNELS.map((n) =>
      Math.round(Number(emulator.mixer.scene.get(`/ch/0${n}/mix`)?.[1])),
    )
  const all = (value: number) => CHANNELS.map(() => value)
  const apply = (request: APIRequestContext, id: number) =>
    data<{ applied: number; failed: unknown }>(
      request,
      'post',
      `${base}/${id}/apply`,
    )
  const save = async (request: APIRequestContext, name: string) =>
    (
      await data<{ configuration: { id: number } }>(request, 'post', base, {
        name,
      })
    ).configuration.id

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    await data(request, 'post', 'connect', {
      kind: 'xair',
      host: '127.0.0.1',
      port: emulator.port,
    })
    mixerId = (await activeMixer(request)).id
    base = `mixers/${mixerId}/configurations`
    await setAll(request, -30)
    quiet = await save(request, 'Quiet')
    await setAll(request, -50)
    low = await save(request, 'Low')
  })

  test.beforeEach(async ({ request }) => {
    await apply(request, 0)
    await setAll(request, -10)
    expect(levels()).toEqual(all(-10))
  })

  test.afterAll(async ({ request }) => {
    for (const id of [quiet, low]) {
      if (id) await request.delete(`/api/mixing/${base}/${id}`)
    }
    await request.post('/api/mixing/disconnect')
    // The console it saved would be a second one for the specs after it.
    await request.delete(`/api/mixing/consoles/${mixerId}`)
    await emulator.close()
  })

  test('a switch the console stopped answering midway, tried again', async ({
    request,
  }) => {
    const { mixer } = emulator
    const answers = mixer.request.bind(mixer)
    let faders = 0
    mixer.drops = (address) => address.endsWith('/mix/fader') && ++faders > 2
    mixer.request = (address) =>
      faders > 2 ? Promise.reject(new Error('silent')) : answers(address)
    const half = await apply(request, quiet)
    mixer.drops = () => false
    mixer.request = answers
    expect(half.failed).not.toBeNull()
    expect(levels()).toEqual([-30, -30, ...all(-10).slice(2)])
    // On the one it was going to, in part: Default is out of the half's reach.
    expect((await activeMixer(request)).activeConfigId).toBe(quiet)

    expect((await apply(request, quiet)).failed).toBeNull()
    expect(levels()).toEqual(all(-30))
    await apply(request, 0)
    expect(levels()).toEqual(all(-10))
  })

  test('a switch the console never answered can be chosen again', async ({
    request,
  }) => {
    const { mixer } = emulator
    const before = levels()
    const answers = mixer.request.bind(mixer)
    mixer.drops = (address) => address.endsWith('/mix/fader')
    mixer.request = () => Promise.reject(new Error('silent'))
    const none = await apply(request, quiet)
    mixer.drops = () => false
    mixer.request = answers
    expect(none.failed).not.toBeNull()
    expect(none.applied).toBe(0)
    expect(levels()).toEqual(before)
    // Said to be on it, as it was saved, the list has nothing left to choose.
    const { activeConfigId, editedSince } = await activeMixer(request)
    expect(activeConfigId === quiet && editedSince === 0).toBe(false)

    expect((await apply(request, quiet)).failed).toBeNull()
    expect(levels()).toEqual(all(-30))
    await apply(request, 0)
    expect(levels()).toEqual(before)
  })

  test('two people switching at once', async ({ request }) => {
    const first = apply(request, quiet)
    await expect.poll(() => levels()[0], { intervals: [1] }).toBe(-30)
    // The second one comes in while the first is still being written.
    expect(levels()).not.toEqual(all(-30))
    await Promise.all([first, apply(request, low)])
    expect(levels()).toEqual(all(-50))
    expect((await activeMixer(request)).activeConfigId).toBe(low)
    await apply(request, 0)
    expect(levels()).toEqual(all(-10))
  })

  test("its scene's number neither deletes nor renames it", async ({
    request,
  }) => {
    await apply(request, quiet)
    // Its scene is the newest one: kept as the mixer left Default.
    let id = 0
    for (let n = low; n < low + 20 && !id; n++) {
      const res = await request.get(`/api/mixing/scenes/${n}`)
      if (res.ok() && (await res.json()).data.kind === 'default') id = n
    }
    expect(id).toBeGreaterThan(0)
    const scene = `/api/mixing/scenes/${id}`
    for (const refused of [
      await request.delete(scene),
      await request.put(scene, { data: { name: 'Mine' } }),
      await request.post('/api/mixing/tools/osc_backup_delete', {
        data: { id },
      }),
    ]) {
      expect(refused.status(), await refused.text()).toBe(400)
    }
    await apply(request, 0)
    expect(levels()).toEqual(all(-10))
  })
})
