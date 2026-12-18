import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Listen holds up under a double tap, a reconnect and a console that stops
 * taking values: two listens started at once run one after the other, so
 * the first one's solo is never taken for the person's own; a listen
 * outlives its connection, so ending it after a reconnect still puts the
 * person's solos back; a listen is kept before its first write and until
 * every solo is back, so a console that fails midway loses none of them.
 */

const SCENE = join(dirname(TEST_DB_PATH), 'mixing', 'mock', 'practice.scn')

/** The practice console stops taking the solo settings (`/config/solo/...`), as a console dropping mid-write would. */
function refuseSoloSettings() {
  const lines = readFileSync(SCENE, 'utf8').split('\n')
  writeFileSync(
    SCENE,
    lines.filter((line) => !line.startsWith('/config/solo ')).join('\n'),
  )
}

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

  /** A reconnect puts the solo settings the practice console lost back, at their defaults. */
  const reconnect = async (request: APIRequestContext) => {
    expect((await request.post('/api/mixing/disconnect')).ok()).toBe(true)
    const again = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect(again.status(), await again.text()).toBe(200)
  }

  test("a listen whose writes fail midway keeps the person's solos, and ending it puts them back", async ({
    request,
  }) => {
    refuseSoloSettings()
    // The other solos are cleared, then PFL can't be set.
    const res = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/05', mode: 'pfl' },
    })
    expect(res.ok()).toBe(false)
    await expect.poll(() => solo(request, 2)).toBe(false)
    expect(await listening(request)).toMatchObject({
      strip: 'ch/05',
      clearedSolos: ['Ch 2'],
    })

    await reconnect(request)
    const ended = await request.delete('/api/mixing/listen')
    expect((await ended.json()).data.restoreFailed).toEqual([])
    await expect.poll(() => solo(request, 2)).toBe(true)
    expect(await listening(request)).toBeNull()
  })

  test('a restore the console fails midway keeps the listen, and ending it again finishes it', async ({
    request,
  }) => {
    await set(request, [{ address: '/config/solo/chmode', value: 'AFL' }])
    const res = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/05', mode: 'pfl' },
    })
    expect(res.status(), await res.text()).toBe(200)
    await expect.poll(() => value(request, '/config/solo/chmode')).toBe('PFL')

    refuseSoloSettings()
    const failed = await request.delete('/api/mixing/listen')
    expect(failed.status(), await failed.text()).toBe(200)
    expect((await failed.json()).data.restoreFailed).not.toEqual([])
    // What the console took is back; the listen stays on for the rest.
    await expect.poll(() => solo(request, 2)).toBe(true)
    expect(await listening(request)).toMatchObject({ strip: 'ch/05' })

    await reconnect(request)
    expect(await listening(request)).toMatchObject({ strip: 'ch/05' })
    const ended = await request.delete('/api/mixing/listen')
    expect((await ended.json()).data.restoreFailed).toEqual([])
    expect(await value(request, '/config/solo/chmode')).toBe('AFL')
    expect(await listening(request)).toBeNull()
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
