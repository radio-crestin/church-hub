import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * A church without OBS still has scenes: the ones it creates in Church Hub.
 * Switching one in the app applies its sound override, and leaving it for a
 * scene with no override goes back to the default mix (or, for what the
 * default doesn't set, to what the console had before). Deleting the scene
 * removes its override.
 */

type Request = APIRequestContext

interface Strip {
  on: boolean
  level: number
}

const STAMP = Date.now()
const SERMON = `E2E Predica ${STAMP}`
const BREAK = `E2E Pauza ${STAMP}`
/** The choir, and a channel only the sermon sets. */
const CHOIR = 31
const SPARE = 32
const START: Strip = { on: true, level: -10 }

const on = (number: number, value: boolean) => ({
  target: { kind: 'channel', number },
  param: 'on',
  value,
})
const level = (number: number, value: number) => ({
  target: { kind: 'channel', number },
  param: 'level',
  value,
})

const sceneIds: number[] = []

async function strip(request: Request, number: number): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  const { on, level } = channels[number - 1] as Strip
  return { on, level: Math.round(level) }
}

const expectStrip = (request: Request, number: number, expected: Strip) =>
  expect.poll(() => strip(request, number)).toEqual(expected)

async function createScene(request: Request, sceneName: string) {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  sceneIds.push((await res.json()).data.id)
  return sceneIds.at(-1) as number
}

async function switchScene(request: Request, sceneName: string) {
  const res = await request.post(
    `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`,
  )
  expect(res.ok()).toBe(true)
}

async function saveMix(request: Request, path: string, values: unknown[]) {
  const res = await request.put(`/api/mixing/mixes/${path}`, {
    data: { values },
  })
  expect(res.status(), await res.text()).toBe(200)
}

test.describe.configure({ mode: 'serial' })

test.describe('Mixing scenes without OBS', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    const status = (
      await (await request.get('/api/livestream/obs/status')).json()
    ).data
    expect(status.connected).toBe(false)

    const connected = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await connected.json()).data.state).toBe('connected')
    await request.put('/api/mixing/following', { data: { following: true } })
    await request.post('/api/mixing/apply', {
      data: {
        changes: [CHOIR, SPARE].flatMap((n) => [
          on(n, START.on),
          level(n, START.level),
        ]),
      },
    })
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/mixes/default')
    for (const id of sceneIds) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    await request.post('/api/mixing/disconnect')
  })

  test('the sermon mutes the choir; a break with no rule brings it back to the default mix', async ({
    request,
  }) => {
    await createScene(request, SERMON)
    await createScene(request, BREAK)
    await saveMix(request, 'default', [on(CHOIR, true), level(CHOIR, -5)])
    await saveMix(request, `scene/${encodeURIComponent(SERMON)}`, [
      on(CHOIR, false),
      level(SPARE, -30),
    ])
    await expectStrip(request, CHOIR, { on: true, level: -5 })

    await switchScene(request, SERMON)
    await expectStrip(request, CHOIR, { on: false, level: -5 })
    await expectStrip(request, SPARE, { on: true, level: -30 })
    const following = (
      await (await request.get('/api/mixing/following')).json()
    ).data
    expect(following.moment.obsScene).toBe(SERMON)
    expect(following.activeLayers).toEqual([
      { scope: 'default', key: '' },
      { scope: 'scene', key: SERMON },
    ])

    await switchScene(request, BREAK)
    // The choir: the default mix's value. The spare channel: as it was.
    await expectStrip(request, CHOIR, { on: true, level: -5 })
    await expectStrip(request, SPARE, START)
  })

  test('deleting a scene removes its override', async ({ request }) => {
    const id = sceneIds[0] as number
    expect(
      (await request.delete(`/api/livestream/obs/scenes/${id}`)).ok(),
    ).toBe(true)
    sceneIds.shift()
    const mixes = (await (await request.get('/api/mixing/mixes')).json()).data
    expect(mixes.filter((mix: { key: string }) => mix.key === SERMON)).toEqual(
      [],
    )
  })
})
