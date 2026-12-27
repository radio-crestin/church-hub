import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The practice room's feedback: Lead Vox (ch 13) hears its wedge (bus 1).
 * At the demo's levels nothing rings; pushing the wedge 2 dB over unity makes
 * 2500 Hz run away on the mic's analyser and its meter clip; pulling it back
 * stops it; a notch on the wedge's EQ lets the same level stay quiet. This is
 * what the ring-out reads on the practice mixer, as on a real stage.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const set = (request: APIRequestContext, values: Record<string, unknown>) =>
  tool(request, 'osc_set_parameter', {
    params: Object.entries(values).map(([address, value]) => ({
      address,
      value,
    })),
  })

/** How far 2500 Hz stands over the analyser around it (±1/3 to ±1 octave), dB. */
async function ringAt2500(request: APIRequestContext) {
  const rta = (await (await request.get('/api/mixing/rta')).json()).data as {
    frequencies: number[]
    bins: number[]
  }
  const nearest = (hz: number) =>
    rta.frequencies.reduce(
      (best, f, i) =>
        Math.abs(Math.log2(f / hz)) <
        Math.abs(Math.log2((rta.frequencies[best] ?? 1) / hz))
          ? i
          : best,
      0,
    )
  const at = rta.bins[nearest(2500)]!
  const around = Math.max(
    rta.bins[nearest(2500 / 2 ** (2 / 3))]!,
    rta.bins[nearest(2500 * 2 ** (2 / 3))]!,
  )
  return at - around
}

async function micLevel(request: APIRequestContext) {
  const { levels } = await tool<{ levels: Record<string, number> }>(
    request,
    'osc_get_levels',
  )
  return levels['ch/13']
}

test.describe('Mixing: the practice room rings', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    const started = await request.post('/api/mixing/rta/recording', {
      data: { intervalMs: 50, source: 'ch/13' },
    })
    expect(started.ok()).toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/rta/recording')
    await request.post('/api/mixing/disconnect')
  })

  test('quiet at the demo levels, runs away over unity, stops when pulled back', async ({
    request,
  }) => {
    test.setTimeout(60_000)
    await expect.poll(() => ringAt2500(request)).toBeLessThan(6)

    await set(request, { '/bus/01/mix/fader': 2 })
    await expect.poll(() => ringAt2500(request)).toBeGreaterThan(20)
    await expect.poll(() => micLevel(request)).toBe(0)

    await set(request, { '/bus/01/mix/fader': 0 })
    await expect.poll(() => ringAt2500(request)).toBeLessThan(6)
  })

  test("a notch on the wedge's EQ keeps the same level quiet", async ({
    request,
  }) => {
    await set(request, {
      '/bus/01/eq/on': true,
      '/bus/01/eq/1/type': 'PEQ',
      '/bus/01/eq/1/f': 2500,
      '/bus/01/eq/1/q': 8,
      '/bus/01/eq/1/g': -6,
      '/bus/01/mix/fader': 2,
    })
    // Long enough for a runaway to grow past 20 dB, were there one.
    await new Promise((r) => setTimeout(r, 2500))
    // The singer's own note can stand out for a beat; a runaway stays over 20 dB, and the mic clipped.
    await expect.poll(() => ringAt2500(request)).toBeLessThan(6)
    expect(await micLevel(request)).toBeLessThan(0)
    await set(request, { '/bus/01/mix/fader': 0 })
  })
})
