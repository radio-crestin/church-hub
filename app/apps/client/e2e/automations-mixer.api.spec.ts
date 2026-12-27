import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  clearMixerAutomations,
  mixerInput,
  pauseAutomations,
  readAutomation,
  readAutomations,
  readRuns,
  saveMixerAutomation,
  switchAutomation,
  type TestAutomation,
} from './helpers/automations'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The mixer's automations on the practice mixer: what they set comes on with
 * their scene or song and goes back when it ends, a hand on the mixer is
 * never undone, a pause and a switch hold them back, a try puts everything
 * back, the history can be undone, contradictions and lost scenes are told,
 * and only a person with `mixing.control` changes one.
 */

type Request = APIRequestContext

interface Strip {
  on: boolean
  level: number
}

const SCENE = `E2E Mixing sermon ${Date.now()}`
const OTHER_SCENE = `E2E Mixing other ${Date.now()}`
const LAST_SCENE = `E2E Mixing end ${Date.now()}`
/** Each test its own channels, so no parameter passes automation's rate limit. */
const CHANNELS = [
  5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26,
  27, 28, 29, 30,
]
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
const always = { kind: 'always' } as const
const during = (...scenes: string[]) => ({ kind: 'scene', scenes }) as const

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

const save = (request: Request, automation: TestAutomation) =>
  saveMixerAutomation(request, automation)

async function selectScene(request: Request, name: string) {
  obs.selectScene(name)
  await expect
    .poll(async () => {
      const res = await request.get('/api/livestream/obs/scenes')
      const scenes = (await res.json()).data as {
        obsSceneName: string
        isCurrent: boolean
      }[]
      return scenes.find((scene) => scene.isCurrent)?.obsSceneName
    })
    .toBe(name)
}

/** A person's hand on the mixer. */
async function byHand(request: Request, changes: unknown[]) {
  const res = await request.post('/api/mixing/apply', { data: { changes } })
  expect(res.status()).toBe(200)
}

const showSong = async (request: Request) => {
  const shown = await request.post('/api/presentation/temporary-song', {
    data: { songId, slideIndex: 0 },
  })
  expect(shown.ok()).toBe(true)
}

/** The last thing one automation did. */
const lastRunOf = async (request: Request, id: number) =>
  (await readRuns(request)).find((run) =>
    run.automations.includes(`mixer:${id}`),
  )

const problemsOf = async (request: Request, id: number) =>
  (await readAutomation(request, `mixer:${id}`))?.problems ?? []

async function tokenFor(request: Request, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: { name: `E2E automations ${permissions} ${Date.now()}`, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return data.token as string
}

test.describe.configure({ mode: 'serial' })

test.describe("The mixer's automations", () => {
  test.beforeAll(async ({ request }) => {
    const connected = await connectFreshPracticeMixer(request)
    expect((await connected.json()).data.state).toBe('connected')

    obs = await startMockObs({ scenes: [SCENE, OTHER_SCENE, LAST_SCENE] })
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
    await clearMixerAutomations(request)
  })

  test.beforeEach(async ({ request }) => {
    await byHand(
      request,
      CHANNELS.flatMap((n) => [on(n, START.on), level(n, START.level)]),
    )
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/presentation/stop')
    await clearMixerAutomations(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    const scenes = await (
      await request.get('/api/livestream/obs/scenes')
    ).json()
    await request.post('/api/livestream/obs/disconnect')
    await obs?.close()
    for (const { id, obsSceneName } of scenes.data) {
      if ([SCENE, OTHER_SCENE, LAST_SCENE].includes(obsSceneName)) {
        await request.delete(`/api/livestream/obs/scenes/${id}`)
      }
    }
    await request.put('/api/livestream/obs/config', {
      data: { host: savedObsConfig.host, port: savedObsConfig.port },
    })
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: true },
    })
    await request.delete(`/api/songs/${songId}`)
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test('the normal mix applies at once, and is listed', async ({ request }) => {
    const values = [level(20, -5), on(21, false)]
    const id = await save(request, { trigger: always, values })

    await expectStrip(request, 20, { on: true, level: -5 })
    await expectStrip(request, 21, { on: false, level: START.level })
    expect(await readAutomation(request, `mixer:${id}`)).toMatchObject({
      type: 'mixer',
      enabled: true,
      paused: false,
      canChange: true,
      problems: [],
      what: { kind: 'mixer', automation: { id, trigger: always, values } },
    })
  })

  test('comes on with any of its scenes, goes back when the scene ends, and the history says so', async ({
    request,
  }) => {
    await selectScene(request, LAST_SCENE)
    await save(request, { trigger: always, values: [level(22, -5)] })
    const id = await save(request, {
      trigger: during(SCENE, OTHER_SCENE),
      values: [level(22, -30), on(23, false)],
    })
    await expectStrip(request, 22, { on: true, level: -5 })

    await selectScene(request, SCENE)
    await expectStrip(request, 22, { on: true, level: -30 })
    await expectStrip(request, 23, { on: false, level: START.level })
    await expect
      .poll(async () => await lastRunOf(request, id))
      .toMatchObject({
        cause: { kind: 'scene', scene: SCENE },
        result: { kind: 'mixer', leftAlone: [], missed: 0 },
        undone: false,
      })
    // One group in Changes, as automation.
    const log = (await (await request.get('/api/mixing/changes')).json()).data
    const step = log.changes.filter(
      (c: { reason: string }) => c.reason === `OBS scene: ${SCENE}`,
    )
    expect(step).toHaveLength(2)
    expect(step[0]).toMatchObject({ source: 'automation' })
    expect(step[0].groupId).toBe(step[1].groupId)

    // From one of its scenes to another it stays as it is; then it ends:
    // the normal mix's value, and what only the scene set as it was.
    await selectScene(request, OTHER_SCENE)
    await selectScene(request, LAST_SCENE)
    await expectStrip(request, 22, { on: true, level: -5 })
    await expectStrip(request, 23, START)
  })

  test("a song's wins over its scene's while the song is on screen", async ({
    request,
  }) => {
    await save(request, {
      trigger: during(SCENE),
      values: [level(24, -20), on(25, false)],
    })
    await save(request, {
      trigger: { kind: 'song', songIds: [songId] },
      values: [level(24, 0), level(26, -15)],
    })
    await selectScene(request, SCENE)
    await expectStrip(request, 24, { on: true, level: -20 })

    await showSong(request)
    await expectStrip(request, 24, { on: true, level: 0 })
    await expectStrip(request, 25, { on: false, level: START.level })
    await expectStrip(request, 26, { on: true, level: -15 })

    // Off the screen: back to the scene's value, and what only the song set as it was.
    await request.post('/api/presentation/stop')
    await expectStrip(request, 24, { on: true, level: -20 })
    await expectStrip(request, 26, START)
    await expectStrip(request, 25, { on: false, level: START.level })
  })

  test('told to stay, its values stay after the scene', async ({ request }) => {
    await selectScene(request, OTHER_SCENE)
    await save(request, {
      trigger: during(SCENE),
      values: [level(5, -25)],
      atEnd: 'leave',
    })
    await save(request, { trigger: during(SCENE), values: [on(6, false)] })
    await selectScene(request, SCENE)
    await expectStrip(request, 5, { on: true, level: -25 })
    await expectStrip(request, 6, { on: false, level: START.level })
    await selectScene(request, OTHER_SCENE)
    await expectStrip(request, 6, START)
    expect(await strip(request, 5)).toEqual({ on: true, level: -25 })
  })

  test('paused or off, nothing is set; back on, it catches up', async ({
    request,
  }) => {
    await selectScene(request, OTHER_SCENE)
    const id = await save(request, {
      trigger: during(SCENE),
      values: [on(27, false)],
    })
    const off = await save(request, {
      trigger: during(SCENE),
      values: [on(7, false)],
      enabled: false,
    })
    await pauseAutomations(request, ['mixer'], true)
    expect(await readAutomation(request, `mixer:${id}`)).toMatchObject({
      enabled: true,
      paused: true,
    })

    await selectScene(request, SCENE)
    await save(request, { trigger: always, values: [level(28, -40)] })
    // Give a step the time it would take, then check nothing moved.
    await new Promise((resolve) => setTimeout(resolve, 1000))
    expect(await strip(request, 27)).toEqual(START)
    expect(await strip(request, 28)).toEqual(START)

    await pauseAutomations(request, ['mixer'], false)
    await expectStrip(request, 27, { on: false, level: START.level })
    await expectStrip(request, 28, { on: true, level: -40 })
    expect(await strip(request, 7)).toEqual(START)

    await switchAutomation(request, `mixer:${off}`, true)
    await expectStrip(request, 7, { on: false, level: START.level })
    await switchAutomation(request, `mixer:${off}`, false)
    await expectStrip(request, 7, START)
  })

  test("passes the preacher's protection and the step limit: a person set it", async ({
    request,
  }) => {
    // Channel 29 is the preacher's: the assistant never lowers it on its own.
    await request.put('/api/mixing/safety', { data: { preacherChannel: 29 } })
    try {
      await save(request, {
        trigger: { kind: 'song', songIds: [songId] },
        values: [level(29, -40)],
      })
      await showSong(request)
      await expectStrip(request, 29, { on: true, level: -40 })
    } finally {
      await request.put('/api/mixing/safety', {
        data: { preacherChannel: null },
      })
    }
  })

  test('what a hand moved is never undone, until another automation needs it', async ({
    request,
  }) => {
    await selectScene(request, OTHER_SCENE)
    const normal = await save(request, {
      trigger: always,
      values: [level(16, -5), level(17, -5)],
    })
    const scene = await save(request, {
      trigger: during(SCENE),
      values: [level(17, -30), on(18, false)],
    })
    await expectStrip(request, 16, { on: true, level: -5 })

    // The scene sets 17 and 18, not 16: the hand on 16 stays through it.
    await byHand(request, [level(16, -18), level(17, -12)])
    await selectScene(request, SCENE)
    await expectStrip(request, 17, { on: true, level: -30 })
    await expectStrip(request, 18, { on: false, level: START.level })
    expect(await strip(request, 16)).toEqual({ on: true, level: -18 })

    // Moved in the middle of the scene, then a song that says nothing of it: still the hand's.
    await byHand(request, [level(17, -26)])
    await save(request, {
      trigger: { kind: 'song', songIds: [songId] },
      values: [level(19, 0)],
    })
    await showSong(request)
    await expectStrip(request, 19, { on: true, level: 0 })
    expect(await strip(request, 17)).toEqual({ on: true, level: -26 })

    // Another setting of the same automation edited: only that one is written.
    await saveMixerAutomation(
      request,
      {
        trigger: always,
        values: [level(16, -5), level(17, -5), level(15, -7)],
      },
      normal,
    )
    await expectStrip(request, 15, { on: true, level: -7 })
    expect(await strip(request, 16)).toEqual({ on: true, level: -18 })

    // The scene ends: what it set goes back, what the hand moved stays, and the history says so.
    await request.post('/api/presentation/stop')
    await selectScene(request, OTHER_SCENE)
    await expectStrip(request, 18, START)
    expect(await strip(request, 16)).toEqual({ on: true, level: -18 })
    expect(await strip(request, 17)).toEqual({ on: true, level: -26 })
    expect((await lastRunOf(request, scene))?.result.leftAlone).toEqual([
      { target: channel(17), param: 'level' },
    ])

    // The scene comes again and sets it: another moment needs it.
    await selectScene(request, SCENE)
    await expectStrip(request, 17, { on: true, level: -30 })
  })

  test('two that disagree are both flagged, and the newer wins; a scene gone from OBS is told', async ({
    request,
  }) => {
    await selectScene(request, OTHER_SCENE)
    const older = await save(request, {
      trigger: during(SCENE),
      values: [level(30, -20), on(8, false)],
    })
    const newer = await save(request, {
      trigger: during(SCENE, LAST_SCENE),
      values: [level(30, -3)],
    })
    const clash = (other: number) => [
      {
        kind: 'clash',
        with: [`mixer:${other}`],
        values: [{ target: channel(30), param: 'level' }],
      },
    ]
    expect(await problemsOf(request, older)).toEqual(clash(newer))
    expect(await problemsOf(request, newer)).toEqual(clash(older))
    await selectScene(request, SCENE)
    await expectStrip(request, 30, { on: true, level: -3 })
    await expectStrip(request, 8, { on: false, level: START.level })

    // One of them off, they no longer disagree.
    await switchAutomation(request, `mixer:${newer}`, false)
    expect(await problemsOf(request, older)).toEqual([])
    await expectStrip(request, 30, { on: true, level: -20 })

    obs.removeScene(LAST_SCENE)
    await expect
      .poll(() => problemsOf(request, newer))
      .toEqual([{ kind: 'lostScene', scene: LAST_SCENE }])
  })

  test('the preview changes nothing; a try goes back by itself, but for what a hand moved', async ({
    request,
  }) => {
    await selectScene(request, OTHER_SCENE)
    const values = [level(9, -30), on(10, false), level(11, START.level)]
    const preview = await request.post('/api/automations/mixer/preview', {
      data: { mixer: null, values },
    })
    expect(preview.status()).toBe(200)
    const shown = (await preview.json()).data.values as {
      before: number | boolean
      after: number | boolean
      changes: boolean
    }[]
    expect(shown.map(({ changes }) => changes)).toEqual([true, true, false])
    expect(shown[1]).toMatchObject({ before: true, after: false })
    expect(await strip(request, 9)).toEqual(START)

    const tried = await request.post('/api/automations/mixer/try', {
      data: { mixer: null, values },
    })
    expect(tried.status()).toBe(200)
    const { endsInMs } = (await tried.json()).data
    expect(endsInMs).toBeGreaterThan(20_000)
    expect(endsInMs).toBeLessThanOrEqual(30_000)
    await expectStrip(request, 9, { on: true, level: -30 })
    await expectStrip(request, 10, { on: false, level: START.level })
    expect((await readAutomations(request)).trying).not.toBeNull()

    await byHand(request, [level(9, -20)])
    expect((await request.delete('/api/automations/mixer/try')).ok()).toBe(true)
    await expectStrip(request, 10, START)
    expect(await strip(request, 9)).toEqual({ on: true, level: -20 })
    expect((await readAutomations(request)).trying).toBeNull()

    // A scene that comes on ends a try first: what was tried is never taken for how the mixer was.
    await save(request, { trigger: during(SCENE), values: [level(12, -30)] })
    await request.post('/api/automations/mixer/try', {
      data: { mixer: null, values: [level(12, -1), on(14, false)] },
    })
    await expectStrip(request, 14, { on: false, level: START.level })
    await selectScene(request, SCENE)
    await expectStrip(request, 12, { on: true, level: -30 })
    await expectStrip(request, 14, START)
    await selectScene(request, OTHER_SCENE)
    await expectStrip(request, 12, START)
  })

  test('what one did can be undone from the history', async ({ request }) => {
    await selectScene(request, OTHER_SCENE)
    const id = await save(request, {
      trigger: during(SCENE),
      values: [level(14, -28)],
    })
    await selectScene(request, SCENE)
    await expectStrip(request, 14, { on: true, level: -28 })
    const run = await lastRunOf(request, id)
    const undone = await request.post(
      `/api/mixing/changes/groups/${run?.changeGroup}/undo`,
    )
    expect(undone.ok()).toBe(true)
    await expectStrip(request, 14, START)
    expect(await lastRunOf(request, id)).toMatchObject({
      id: run?.id,
      undone: true,
    })
  })

  test('refuses an automation it cannot keep', async ({ request }) => {
    const status = async (automation: Record<string, unknown>) =>
      (
        await request.post('/api/automations/mixer', {
          data: {
            ...mixerInput({ trigger: always, values: [on(1, true)] }),
            ...automation,
          },
        })
      ).status()
    expect(await status({ values: [] })).toBe(400)
    expect(
      await status({ values: [{ address: '/ch/01/mix/on', value: 0 }] }),
    ).toBe(400)
    expect(await status({ trigger: during() })).toBe(400)
    expect(await status({ trigger: { kind: 'content' } })).toBe(400)
    expect(await status({ atEnd: 'fade' })).toBe(400)
    expect(await status({ enabled: 'yes' })).toBe(400)
    expect(
      await status({ trigger: { kind: 'song', songIds: [999_999_999] } }),
    ).toBe(404)
    expect(await status({ mixer: { kind: 'console', id: 'none' } })).toBe(404)
    // The mixer's setup is a person's alone.
    expect(
      await status({
        values: [
          {
            target: { kind: 'headamp', number: 1 },
            param: 'phantom',
            value: true,
          },
        ],
      }),
    ).toBe(400)
    const none = '/api/automations/mixer/999999999'
    expect((await request.delete(none)).status()).toBe(404)
    expect((await readAutomations(request)).items).not.toContainEqual(
      expect.objectContaining({ type: 'mixer' }),
    )
  })

  test('seeing needs mixing.view, changing mixing.control, and never an AI agent', async ({
    request,
    baseURL,
  }) => {
    const id = await save(request, { trigger: always, values: [level(20, -5)] })
    await expectStrip(request, 20, { on: true, level: -5 })
    const call = async (
      headers: Record<string, string>,
      method: string,
      path: string,
      body?: unknown,
    ) => {
      const res = await fetch(`${baseURL}/api/automations${path}`, {
        method,
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return { status: res.status, body: await res.json().catch(() => null) }
    }
    const user = async (permissions: string[]) => ({
      'X-User-Auth': await tokenFor(request, permissions),
    })
    const viewer = await user(['mixing.view'])
    const controller = await user(['mixing.view', 'mixing.control'])
    const none = await user(['control_room.view'])
    const agents = await request.get('/api/mixing/agents/connection')
    const agent = {
      Authorization: `Bearer ${(await agents.json()).data.token}`,
    }

    const input = mixerInput({ trigger: always, values: [level(20, -9)] })
    const values = { mixer: null, values: [level(20, -9)] }
    const changes: [string, string, unknown?][] = [
      ['POST', '/mixer', input],
      ['PUT', `/mixer/${id}`, input],
      ['PUT', `/items/mixer:${id}`, { enabled: false }],
      ['PUT', '/paused', { types: ['mixer'], paused: true }],
      ['POST', '/mixer/try', values],
      ['DELETE', '/mixer/try'],
      ['DELETE', `/mixer/${id}`],
    ]
    for (const who of [viewer, none, agent]) {
      for (const [method, path, body] of changes) {
        const { status } = await call(who, method, path, body)
        expect(status, `${method} ${path}`).toBe(403)
      }
    }
    expect((await call(none, 'GET', '')).status).toBe(403)
    expect((await call(agent, 'GET', '')).status).toBe(200)
    expect((await call(agent, 'POST', '/mixer/preview', values)).status).toBe(
      200,
    )
    const seen = await call(viewer, 'GET', '')
    expect(seen.status).toBe(200)
    expect(seen.body.data.canPause).toEqual([])
    expect(seen.body.data.items).toEqual([
      expect.objectContaining({ key: `mixer:${id}`, canChange: false }),
    ])
    expect(await strip(request, 20)).toEqual({ on: true, level: -5 })

    expect((await call(controller, 'PUT', `/mixer/${id}`, input)).status).toBe(
      200,
    )
    await expectStrip(request, 20, { on: true, level: -9 })
    expect((await call(controller, 'DELETE', `/mixer/${id}`)).status).toBe(200)
  })

  test("the switches and pauses can't be written through the settings", async ({
    request,
  }) => {
    for (const key of ['automations_paused', 'automations_off']) {
      const res = await request.post('/api/settings/app_settings', {
        data: { key, value: '["mixer"]' },
      })
      expect(res.ok(), key).toBe(false)
    }
    expect((await readAutomations(request)).paused).toEqual([])
  })
})
