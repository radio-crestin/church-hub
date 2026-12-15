import { type APIRequestContext, expect, test } from '@playwright/test'

import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'

/**
 * Mixing follows the service on the practice mixer: the default mix
 * applies, an OBS scene's override applies while the scene is on air and
 * goes back when it leaves, a song's override applies on top of the scene
 * while the song is on screen, nothing is applied while paused, and only
 * `mixing.use` may change a mix or pause.
 */

type Request = APIRequestContext

interface Strip {
  on: boolean
  level: number
}

const SCENE = `E2E Mixing sermon ${Date.now()}`
const OTHER_SCENE = `E2E Mixing other ${Date.now()}`
/** Channels no other spec touches, and what they start at. */
/** Each test its own, so no parameter passes automation's rate limit. */
const CHANNELS = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30]
const START: Strip = { on: true, level: -10 }

const channel = (number: number) => ({ kind: 'channel', number })
const on = (number: number, value: boolean) => ({
  target: channel(number),
  param: 'on',
  value,
})
const level = (number: number, value: number) => ({
  target: channel(number),
  param: 'level',
  value,
})

let obs: MockObs
let savedObsConfig: { host: string; port: number }
let songId: number
const createdUsers: number[] = []

async function strip(request: Request, number: number): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  const { on, level } = channels[number - 1] as Strip
  return { on, level: Math.round(level) }
}

const expectStrip = (request: Request, number: number, expected: Strip) =>
  expect.poll(() => strip(request, number)).toEqual(expected)

async function following(request: Request) {
  const res = await request.get('/api/mixing/following')
  expect(res.status()).toBe(200)
  return (await res.json()).data
}

async function saveMix(request: Request, path: string, values: unknown[]) {
  const res = await request.put(`/api/mixing/mixes/${path}`, {
    data: { values },
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}

const removeMix = (request: Request, path: string) =>
  request.delete(`/api/mixing/mixes/${path}`)

const sceneMix = (name: string) => `scene/${encodeURIComponent(name)}`

async function selectScene(request: Request, name: string) {
  obs.selectScene(name)
  await expect
    .poll(async () => (await following(request)).moment.obsScene)
    .toBe(name)
}

/** Every test channel back on at -10 dB, with nothing following. */
async function resetChannels(request: Request) {
  const res = await request.post('/api/mixing/apply', {
    data: {
      changes: CHANNELS.flatMap((n) => [
        on(n, START.on),
        level(n, START.level),
      ]),
    },
  })
  expect(res.status()).toBe(200)
  // The operator's writes lock what they wrote from automation: hand it back.
  await request.post('/api/mixing/locks/resume', { data: { all: true } })
}

async function tokenFor(request: Request, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: {
      name: `E2E mixing follow ${permissions} ${Date.now()}`,
      permissions,
    },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return data.token as string
}

test.describe.configure({ mode: 'serial' })

test.describe('Mixing follows the service', () => {
  test.beforeAll(async ({ request }) => {
    const connected = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await connected.json()).data.state).toBe('connected')

    obs = await startMockObs()
    savedObsConfig = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    await request.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: obs.port, password: '' },
    })
    expect((await request.post('/api/livestream/obs/connect')).ok()).toBe(true)
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/livestream/obs/status')).json()).data
            .connected,
      )
      .toBe(true)

    // Scene automation would switch OBS to the songs scene: the scene here is the spec's.
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })

    const song = await request.post('/api/songs', {
      data: {
        title: `E2E Mixing soloist ${Date.now()}`,
        slides: [{ content: 'Only slide', sortOrder: 0 }],
      },
    })
    expect(song.status()).toBe(201)
    songId = (await song.json()).data.id
  })

  test.beforeEach(async ({ request }) => {
    await request.put('/api/mixing/following', { data: { following: true } })
    await resetChannels(request)
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/stop')
    for (const path of [
      'default',
      sceneMix(SCENE),
      sceneMix(OTHER_SCENE),
      `song/${songId}`,
    ]) {
      await removeMix(request, path)
    }
  })

  test.afterAll(async ({ request }) => {
    await request.put('/api/mixing/following', { data: { following: true } })
    await resetChannels(request)
    await request.post('/api/mixing/disconnect')
    await request.post('/api/livestream/obs/disconnect')
    await obs?.close()
    await request.put('/api/livestream/obs/config', {
      data: { host: savedObsConfig.host, port: savedObsConfig.port },
    })
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: true },
    })
    await request.delete(`/api/songs/${songId}`)
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test('the default mix applies at once, a scene override while on air, a song override on top while on screen', async ({
    request,
  }) => {
    await test.step('the default mix applies at once', async () => {
      const saved = await saveMix(request, 'default', [
        level(20, -5),
        on(21, false),
      ])
      expect(saved).toMatchObject({
        scope: 'default',
        key: '',
        affectsRoom: true,
      })

      await expectStrip(request, 20, { on: true, level: -5 })
      await expectStrip(request, 21, { on: false, level: START.level })
      const status = await following(request)
      expect(status.state).toBe('following')
      expect(status.activeLayers).toEqual([{ scope: 'default', key: '' }])
      expect(status.effective).toHaveLength(2)

      const mixes = (await (await request.get('/api/mixing/mixes')).json()).data
      expect(mixes).toContainEqual(
        expect.objectContaining({ scope: 'default', values: saved.values }),
      )
    })

    await test.step('an OBS scene override applies on air and goes back when the scene leaves', async () => {
      await saveMix(request, 'default', [level(22, -5)])
      await saveMix(request, sceneMix(SCENE), [level(22, -30), on(23, false)])
      await expectStrip(request, 22, { on: true, level: -5 })

      await selectScene(request, SCENE)
      await expectStrip(request, 22, { on: true, level: -30 })
      await expectStrip(request, 23, { on: false, level: START.level })
      expect((await following(request)).activeLayers).toEqual([
        { scope: 'default', key: '' },
        { scope: 'scene', key: SCENE },
      ])
      // One logged group in Changes, as automation, undoable like any other.
      const log = (await (await request.get('/api/mixing/changes')).json()).data
      const sceneStep = log.changes.filter(
        (c: { reason: string }) => c.reason === `OBS scene: ${SCENE}`,
      )
      expect(sceneStep).toHaveLength(2)
      expect(sceneStep[0]).toMatchObject({ source: 'automation' })
      expect(sceneStep[0].groupId).toBe(sceneStep[1].groupId)

      // Leaving: the default's value, and what only the scene set as it was.
      await selectScene(request, OTHER_SCENE)
      await expectStrip(request, 22, { on: true, level: -5 })
      await expectStrip(request, 23, START)
    })

    await test.step('a song override applies on top of the scene while the song is on screen', async () => {
      // Only the scene and the song here: the default mix goes.
      await removeMix(request, 'default')
      await saveMix(request, sceneMix(SCENE), [level(24, -20), on(25, false)])
      await saveMix(request, `song/${songId}`, [level(24, 0), level(26, -15)])
      await selectScene(request, SCENE)
      await expectStrip(request, 24, { on: true, level: -20 })

      const shown = await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      expect(shown.ok()).toBe(true)
      await expectStrip(request, 24, { on: true, level: 0 })
      await expectStrip(request, 25, { on: false, level: START.level })
      await expectStrip(request, 26, { on: true, level: -15 })
      const status = await following(request)
      expect(status.moment).toEqual({ obsScene: SCENE, songId })
      expect(
        status.activeLayers.map((l: { scope: string }) => l.scope),
      ).toEqual(['scene', 'song'])
      expect(status.effective).toContainEqual({
        value: level(24, 0),
        scope: 'song',
        key: String(songId),
      })

      // Off the screen: back to the scene's value, and what only the song set as it was.
      await request.post('/api/presentation/stop')
      await expectStrip(request, 24, { on: true, level: -20 })
      await expectStrip(request, 26, START)
      await expectStrip(request, 25, { on: false, level: START.level })
    })
  })

  test('paused, nothing is applied and following again catches up; a saved override passes the safety limits, but not the operator', async ({
    request,
  }) => {
    await selectScene(request, OTHER_SCENE)
    await saveMix(request, sceneMix(SCENE), [on(27, false)])
    const paused = await request.put('/api/mixing/following', {
      data: { following: false },
    })
    expect((await paused.json()).data).toMatchObject({
      following: false,
      state: 'paused',
    })

    await selectScene(request, SCENE)
    await saveMix(request, 'default', [level(28, -40)])
    // Give a follow step the time it would take, then check nothing moved.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await strip(request, 27)).toEqual(START)
    expect(await strip(request, 28)).toEqual(START)

    await request.put('/api/mixing/following', { data: { following: true } })
    await expectStrip(request, 27, { on: false, level: START.level })
    await expectStrip(request, 28, { on: true, level: -40 })

    // Channel 29 is the preacher's: automation never lowers it on its own.
    await request.put('/api/mixing/safety', { data: { preacherChannel: 29 } })
    try {
      // The operator takes channel 30 over on the desk (Church Hub's own move).
      await request.post('/api/mixing/apply', {
        data: { changes: [level(30, -12)] },
      })
      await saveMix(request, `song/${songId}`, [level(29, -40), level(30, -30)])
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      // 30 dB down at once, on the protected channel: the user saved it.
      await expectStrip(request, 29, { on: true, level: -40 })
      const log = (await (await request.get('/api/mixing/changes')).json()).data
      const skipped = log.changes.find(
        (c: { status: string; change: { target: { number?: number } } }) =>
          c.status === 'skipped' && c.change.target.number === 30,
      )
      expect(skipped).toMatchObject({
        source: 'automation',
        skipReason: 'locked',
      })
      expect(await strip(request, 30)).toEqual({ on: true, level: -12 })
    } finally {
      await request.put('/api/mixing/safety', {
        data: { preacherChannel: null },
      })
    }
  })

  test('a mix changes one setting at a time, saves the console, refuses what it cannot keep, and needs mixing.use', async ({
    request,
    baseURL,
  }) => {
    await test.step('changes one setting of a mix at a time, keeping the rest', async () => {
      const patch = async (path: string, body: unknown) => {
        const res = await request.patch(`/api/mixing/mixes/${path}`, {
          data: body,
        })
        expect(res.status(), await res.text()).toBe(200)
        return (await res.json()).data
      }
      // A new layer from one mute; then a fader beside it.
      expect(await patch('default', { set: [on(21, false)] })).toMatchObject({
        values: [on(21, false)],
      })
      const both = await patch('default', { set: [level(21, -20)] })
      expect(both.values).toEqual([on(21, false), level(21, -20)])
      await expectStrip(request, 21, { on: false, level: -20 })

      // Dropping the mute keeps the fader.
      const fader = await patch('default', {
        remove: [{ target: channel(21), param: 'on' }],
      })
      expect(fader.values).toEqual([level(21, -20)])
      // The last value gone, the layer goes too.
      expect(
        await patch('default', {
          remove: [{ target: channel(21), param: 'level' }],
        }),
      ).toBeNull()
      const mixes = (await (await request.get('/api/mixing/mixes')).json()).data
      expect(
        mixes.filter((m: { scope: string }) => m.scope === 'default'),
      ).toEqual([])
      expect(
        (
          await request.patch('/api/mixing/mixes/default', { data: {} })
        ).status(),
      ).toBe(400)
    })

    await test.step('saves the console as the default mix', async () => {
      await resetChannels(request)
      const res = await request.post('/api/mixing/mixes/default/capture', {
        data: { params: [level(20, 0), on(21, true)] },
      })
      expect(res.status()).toBe(200)
      expect((await res.json()).data.values).toEqual([
        level(20, START.level),
        on(21, START.on),
      ])
      await removeMix(request, 'default')
    })

    await test.step('refuses a mix it cannot keep', async () => {
      const put = (path: string, values: unknown) =>
        request.put(`/api/mixing/mixes/${path}`, { data: { values } })
      expect((await put('default', [])).status()).toBe(400)
      // Only a scene or a song has overrides.
      expect((await put('content/song', [on(1, true)])).status()).toBe(404)
      expect((await put('song/999999999', [on(1, true)])).status()).toBe(404)
      expect(
        (
          await put('default', [{ address: '/ch/01/mix/on', value: 0 }])
        ).status(),
      ).toBe(400)
      expect((await removeMix(request, sceneMix('E2E none'))).status()).toBe(
        404,
      )
    })

    // Reading, changing and pausing need mixing.use.
    const call = (
      token: string,
      method: string,
      path: string,
      body?: unknown,
    ) =>
      fetch(`${baseURL}${path}`, {
        method,
        headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    const controller = await tokenFor(request, ['mixing.use'])
    const none = await tokenFor(request, ['mixing.setup'])

    expect((await call(controller, 'GET', '/api/mixing/mixes')).status).toBe(
      200,
    )
    expect(
      (await call(controller, 'GET', '/api/mixing/following')).status,
    ).toBe(200)
    expect((await call(none, 'GET', '/api/mixing/following')).status).toBe(403)
    const values = { values: [level(20, -5)] }
    expect(
      (await call(none, 'PUT', '/api/mixing/mixes/default', values)).status,
    ).toBe(403)
    expect(
      (
        await call(none, 'PUT', '/api/mixing/following', {
          following: false,
        })
      ).status,
    ).toBe(403)
    expect(
      (await call(controller, 'PUT', '/api/mixing/mixes/default', values))
        .status,
    ).toBe(200)
    expect(
      (await call(controller, 'DELETE', '/api/mixing/mixes/default')).status,
    ).toBe(200)
  })
})
