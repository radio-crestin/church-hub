import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Listen holds up under a double tap and a reconnect: two listens started
 * at once run one after the other, so the first one's solo is never taken
 * for the person's own; a listen outlives its connection, so ending it after
 * a reconnect still puts the person's solos back.
 */

test.describe.configure({ mode: 'serial' })

async function value(request: APIRequestContext, address: string) {
  const res = await request.post('/api/mixing/tools/osc_get_parameter', {
    data: { address },
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data[0].value as string | number | boolean
}

const solo = (request: APIRequestContext, sw: number) =>
  value(request, `/-stat/solosw/${String(sw).padStart(2, '0')}`)

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number }[],
) {
  const res = await request.post('/api/mixing/tools/osc_set_parameter', {
    data: { params },
  })
  expect(res.status(), await res.text()).toBe(200)
}

const listening = async (request: APIRequestContext) =>
  (await (await request.get('/api/mixing/listen')).json()).data as {
    strip: string
    clearedSolos: string[]
  } | null

test.describe('Mixing: Listen races (practice mixer)', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  })

  test.beforeEach(async ({ request }) => {
    await set(request, [{ address: '/-stat/solosw/02', value: 'ON' }])
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    await request.post('/api/mixing/disconnect')
  })

  test("two listens at once never keep the first one's solo as the person's own", async ({
    request,
  }) => {
    const [first, second] = await Promise.all([
      request.post('/api/mixing/listen', { data: { strip: 'ch/05' } }),
      request.post('/api/mixing/listen', { data: { strip: 'ch/07' } }),
    ])
    expect(first.status(), await first.text()).toBe(200)
    expect(second.status(), await second.text()).toBe(200)
    // Whichever ran second moved the listen: both remember only the person's own solo.
    expect((await first.json()).data.clearedSolos).toEqual(['Ch 2'])
    expect((await second.json()).data.clearedSolos).toEqual(['Ch 2'])
    expect((await listening(request))?.clearedSolos).toEqual(['Ch 2'])

    const ended = await request.delete('/api/mixing/listen')
    expect((await ended.json()).data.restoreFailed).toEqual([])
    await expect.poll(() => solo(request, 2)).toBe(true)
    await expect.poll(() => solo(request, 5)).toBe(false)
    await expect.poll(() => solo(request, 7)).toBe(false)
  })

  test("a listen outlives a reconnect, and ending it puts the person's solos back", async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/05' },
    })
    expect(res.status(), await res.text()).toBe(200)
    await expect.poll(() => solo(request, 2)).toBe(false)

    expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
    const again = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect(again.status(), await again.text()).toBe(200)
    expect(await listening(request)).toMatchObject({
      strip: 'ch/05',
      clearedSolos: ['Ch 2'],
    })

    const ended = await request.delete('/api/mixing/listen')
    expect((await ended.json()).data.restoreFailed).toEqual([])
    await expect.poll(() => solo(request, 2)).toBe(true)
    await expect.poll(() => solo(request, 5)).toBe(false)
    expect(await listening(request)).toBeNull()
  })
})
