import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Every setting of the console's parameter table, not only mutes and
 * faders: GET /api/mixing/settings lists a part of the console with its live
 * values, POST /api/mixing/apply writes a setting (checked against the
 * table), and a scene's override of a setting reaches the demo mixer
 * when the scene goes on air, the default mix untouched.
 */

type Request = APIRequestContext

interface Setting {
  target: { kind: string; number?: number }
  param: string
  address: string
  value: boolean | number | string
}

const STAMP = Date.now()
const SCENE = `E2E Settings ${STAMP}`
const OTHER = `E2E Settings other ${STAMP}`
/** Channels no other spec touches. */
const CHANNEL = 29
const ch = `ch/${CHANNEL}`
const sceneIds: number[] = []

const setting = (param: string, value: number | string) => ({
  target: { kind: 'channel', number: CHANNEL },
  param,
  value,
})

async function settings(request: Request, prefix: string): Promise<Setting[]> {
  const res = await request.get(
    `/api/mixing/settings?prefix=${encodeURIComponent(prefix)}`,
  )
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}

async function valueOf(request: Request, prefix: string, address: string) {
  const found = (await settings(request, prefix)).find(
    (one) => one.address === address,
  )
  return found?.value
}

async function apply(request: Request, changes: unknown[]) {
  return request.post('/api/mixing/apply', { data: { changes } })
}

async function createScene(request: Request, sceneName: string) {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  sceneIds.push((await res.json()).data.id)
}

async function switchScene(request: Request, sceneName: string) {
  const res = await request.post(
    `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`,
  )
  expect(res.ok()).toBe(true)
}

test.describe.configure({ mode: 'serial' })

test.describe('Mixing settings', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await res.json()).data.state).toBe('connected')
    await request.put('/api/mixing/following', { data: { following: true } })
    const reset = await apply(request, [
      setting('eq/1/g', 0),
      setting('mix/pan', 0),
      setting('dyn/on', 'OFF'),
      { target: { kind: 'console' }, param: 'dca/1/fader', value: 0 },
    ])
    expect(reset.status(), await reset.text()).toBe(200)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/mixes/default')
    for (const name of [SCENE, OTHER]) {
      await request.delete(
        `/api/mixing/mixes/scene/${encodeURIComponent(name)}`,
      )
    }
    for (const id of sceneIds) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
  })

  test("a strip's settings come with their live values, a setting written reaches the console (a wrong one refused), and a scene's override reaches it on air", async ({
    request,
  }) => {
    await test.step("a strip's settings come with what sets them and the live value", async () => {
      const list = await settings(request, ch)
      const own = list.filter((one) => one.target.kind === 'channel')
      const byParam = new Map(own.map((one) => [one.param, one]))
      for (const param of [
        'mix/pan',
        'preamp/trim',
        'preamp/hpf',
        'eq/1/g',
        'eq/4/f',
        'gate/thr',
        'dyn/ratio',
        'delay/time',
        'mix/05/pan',
      ]) {
        expect(byParam.get(param), param).toMatchObject({
          target: { kind: 'channel', number: CHANNEL },
          address: `/${ch}/${param}`,
        })
      }
      // The mute and the fader keep their own names.
      expect(byParam.get('on')).toMatchObject({ address: `/${ch}/mix/on` })
      expect(byParam.get('level')).toMatchObject({
        address: `/${ch}/mix/fader`,
      })
      expect(typeof byParam.get('on')?.value).toBe('boolean')
      expect(
        list.find((one) => one.address === `/${ch}/mix/05/level`),
      ).toMatchObject({
        target: { kind: 'send', channel: CHANNEL, bus: 5 },
        param: 'level',
      })

      const dcas = await settings(request, 'dca/1')
      expect(dcas.find((one) => one.param === 'dca/1/fader')).toMatchObject({
        target: { kind: 'console' },
      })
    })
    await test.step('a setting written reaches the console; a wrong one is refused', async () => {
      const res = await apply(request, [
        setting('eq/1/g', 4.5),
        setting('mix/pan', -40),
        setting('dyn/on', 'ON'),
        { target: { kind: 'console' }, param: 'dca/1/fader', value: -6 },
      ])
      expect(res.status(), await res.text()).toBe(200)
      expect(await valueOf(request, ch, `/${ch}/eq/1/g`)).toBeCloseTo(4.5, 1)
      expect(await valueOf(request, ch, `/${ch}/mix/pan`)).toBeCloseTo(-40, 0)
      expect(await valueOf(request, ch, `/${ch}/dyn/on`)).toBe('ON')
      expect(await valueOf(request, 'dca/1', '/dca/1/fader')).toBeCloseTo(-6, 0)

      // A bus's `mix/01` is its matrix send, and links pair channels.
      const more = await apply(request, [
        {
          target: { kind: 'bus', number: 16 },
          param: 'mix/01/level',
          value: -20,
        },
        {
          target: { kind: 'console' },
          param: 'config/chlink/29-30',
          value: 'OFF',
        },
      ])
      expect(more.status(), await more.text()).toBe(200)
      expect(
        await valueOf(request, 'bus/16', '/bus/16/mix/01/level'),
      ).toBeCloseTo(-20, 0)

      for (const wrong of [
        setting('eq/1/g', '4'),
        setting('eq/9/g', 1),
        setting('mix/fader', -10),
        setting('dyn/on', 'MAYBE'),
        { target: { kind: 'console' }, param: `${ch}/mix/pan`, value: 0 },
        { target: { kind: 'console' }, param: '-action/initall', value: 1 },
      ]) {
        const refused = await apply(request, [wrong])
        expect(refused.status(), JSON.stringify(wrong)).toBe(400)
      }
    })
    await test.step("a scene's setting override reaches the console on air; the default mix stays as it was", async () => {
      await createScene(request, SCENE)
      await createScene(request, OTHER)
      await switchScene(request, OTHER)
      await request.post('/api/mixing/locks/resume', { data: { all: true } })
      const saved = await request.put('/api/mixing/mixes/default', {
        data: { values: [setting('eq/1/g', 2)] },
      })
      expect(saved.status(), await saved.text()).toBe(200)
      await expect
        .poll(() => valueOf(request, ch, `/${ch}/eq/1/g`))
        .toBeCloseTo(2, 1)

      const override = await request.patch(
        `/api/mixing/mixes/scene/${encodeURIComponent(SCENE)}`,
        { data: { set: [setting('eq/1/g', -3), setting('gate/on', 'ON')] } },
      )
      expect(override.status(), await override.text()).toBe(200)
      // Not on air: saved only.
      expect(await valueOf(request, ch, `/${ch}/eq/1/g`)).toBeCloseTo(2, 1)

      await switchScene(request, SCENE)
      await expect
        .poll(() => valueOf(request, ch, `/${ch}/eq/1/g`))
        .toBeCloseTo(-3, 1)
      expect(await valueOf(request, ch, `/${ch}/gate/on`)).toBe('ON')

      const mixes = (await (await request.get('/api/mixing/mixes')).json())
        .data as { scope: string; values: unknown[] }[]
      const defaultMix = mixes.find((mix) => mix.scope === 'default')
      expect(defaultMix?.values).toEqual([setting('eq/1/g', 2)])

      await switchScene(request, OTHER)
      await expect
        .poll(() => valueOf(request, ch, `/${ch}/eq/1/g`))
        .toBeCloseTo(2, 1)
    })
  })
})
