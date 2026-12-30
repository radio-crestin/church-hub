import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import {
  clearMixerAutomations,
  saveMixerAutomation,
} from './helpers/automations'
import {
  type FakeObsSync,
  PATTERN,
  startFakeObsSync,
} from './helpers/fake-obs-sync'
import { savedInObs } from './helpers/mix-in-obs'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * OBS camera sync (CH-296) end to end against a stand-in OBS whose cameras
 * are 120, 100 and 210 ms late and whose recordings are real clips: the
 * tools run on Livestream's one OBS connection, the test measures each
 * camera within a third of a frame, apply lines them up (a second test reads 0),
 * undo puts OBS back, profiles save and apply, and only mixing.control may
 * change anything. The phone's flash page is served by Church Hub itself.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

const SYNC_SCENE = 'Church Hub sync test'
const SYNC_FILTER = 'Church Hub sync delay'
/** One frame at the stand-in's 30 fps. */
const FRAME_MS = 34
/** How near a camera is measured: the flashes fall all over a frame, so nearer than one. */
const NEAR_MS = 11

let obs: FakeObsSync
let savedObsConfig: { host: string; port: number }

interface CameraResult {
  name: string
  delayMs: number
  confidence: string
  problem?: string
}

async function call<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.ok(), `${name}: ${await res.text()}`).toBe(true)
  return (await res.json()).data as T
}

/** A request from this computer with no credentials: view rights only. */
function viewer() {
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
  })
}

const input = (name: string) => {
  const found = obs.inputs.find((i) => i.inputName === name)
  if (!found) throw new Error(`no input ${name}`)
  return found
}
const ownDelay = (name: string) =>
  Number(
    input(name).filters.find((f) => f.filterName === SYNC_FILTER)
      ?.filterSettings.delay_ms ?? 0,
  )

/** A whole test from Church Hub's own flash screen (obs_sync_signal); returns the measured run. */
interface Measured {
  status: string
  error?: string
  results: CameraResult[]
  summary: string[]
  other?: { name: string; problem?: string }
  plan: { audio: { toMs: number }; other?: { name: string; toMs: number } }
}

/**
 * The measurement once it says it ended, measured or failed. Till then FFmpeg records and reads its clip, for as long
 * as the computer is busy: that is no part of the test's own time.
 */
function ended(request: APIRequestContext): Promise<Measured> {
  const waitSeconds = 120
  test.setTimeout(test.info().timeout + waitSeconds * 1000)
  return call(request, 'obs_sync_status', { waitSeconds })
}

async function measure(request: APIRequestContext, start: object = {}) {
  const started = await call<{ status: string; page: { path: string } }>(
    request,
    'obs_sync_start',
    start,
  )
  expect(started.status).toBe('waiting')
  const ready = await call<{ go: boolean; pattern: { offsetsMs: number[] } }>(
    request,
    'obs_sync_signal',
    { event: 'ready' },
  )
  expect(ready.go).toBe(true)
  expect(ready.pattern.offsetsMs, 'the stand-in flashes them').toEqual(
    PATTERN.offsetsMs,
  )
  await call(request, 'obs_sync_signal', { event: 'done' })
  return ended(request)
}

/** A test with two sounds: the flash screen changes OBS to the second one between its two rounds. */
async function measureBoth(
  request: APIRequestContext,
  betweenRounds: () => void,
) {
  await call(request, 'obs_sync_start')
  const { pattern } = await call<{
    pattern: { offsetsMs: number[]; switchAtMs: number }
  }>(request, 'obs_sync_signal', { event: 'ready' })
  expect(pattern.offsetsMs).toHaveLength(16)
  expect(pattern.switchAtMs).toBeGreaterThan(pattern.offsetsMs[7] ?? 0)
  expect(pattern.switchAtMs).toBeLessThan(pattern.offsetsMs[8] ?? 0)
  await call(request, 'obs_sync_signal', { event: 'switch' })
  betweenRounds()
  await call(request, 'obs_sync_signal', { event: 'done' })
  return ended(request)
}

/** The app's socket, as a page has it: what Church Hub tells every screen. */
function listen(baseURL: string) {
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws`)
  const messages: { type: string; payload?: Record<string, unknown> }[] = []
  socket.onmessage = (event) => messages.push(JSON.parse(String(event.data)))
  const opened = new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  const scenes = () =>
    messages
      .filter((m) => m.type === 'obs_current_scene')
      .map((m) => m.payload?.sceneName)
  return { socket, opened, scenes }
}

const delayOf = (results: CameraResult[], name: string) =>
  results.find((r) => r.name === name)?.delayMs ?? Number.NaN

test.describe.configure({ mode: 'serial' })

test.describe('OBS camera sync', () => {
  test.beforeAll(async ({ request }) => {
    obs = await startFakeObsSync()
    savedObsConfig = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: false },
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/tools/obs_sync_cancel', { data: {} })
    await request.post('/api/livestream/obs/disconnect')
    await obs?.close()
    await request.put('/api/livestream/obs/config', {
      data: { host: savedObsConfig.host, port: savedObsConfig.port },
    })
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: true },
    })
  })

  test('every OBS tool is a mixing tool', async ({ request }) => {
    const res = await request.get('/api/mixing/tools')
    const names = ((await res.json()).data as { name: string }[]).map(
      (t) => t.name,
    )
    for (const name of [
      'obs_connect',
      'obs_status',
      'obs_sync_apply',
      'obs_sync_cancel',
      'obs_sync_profile_apply',
      'obs_sync_profile_delete',
      'obs_sync_profile_list',
      'obs_sync_profile_save',
      'obs_sync_signal',
      'obs_sync_start',
      'obs_sync_status',
      'obs_sync_undo',
    ]) {
      expect(names, name).toContain(name)
    }
  })

  test('obs_connect saves and uses Livestream’s one OBS connection', async ({
    request,
  }) => {
    const connected = await call<{
      connection: { connected: boolean; port: number; obsVersion: string }
      cameras: { name: string; maybeOverlay?: boolean }[]
      audioInputs: { name: string; mixerCandidate?: string }[]
    }>(request, 'obs_connect', {
      host: '127.0.0.1',
      port: obs.port,
      password: '',
    })
    expect(connected.connection).toMatchObject({
      connected: true,
      port: obs.port,
      obsVersion: '32.0.0 (e2e)',
    })
    expect(connected.cameras.map((c) => c.name).sort()).toEqual([
      'Close-up',
      'Phone (NDI)',
      'Stage wide',
    ])
    expect(
      connected.cameras.find((c) => c.name === 'Phone (NDI)')?.maybeOverlay,
    ).toBe(true)
    expect(
      connected.audioInputs.find((a) => a.name === 'Mixer (X32 USB)')
        ?.mixerCandidate,
    ).toBe('default')

    // Livestream shows the same connection and settings: nothing of its own.
    const config = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data
    expect(config.port).toBe(obs.port)
    const status = (
      await (await request.get('/api/livestream/obs/status')).json()
    ).data
    expect(status.connected).toBe(true)
  })

  test('a viewer reads OBS but changes nothing', async () => {
    const view = await viewer()
    try {
      const status = await view.post('/api/mixing/tools/obs_status', {
        data: {},
      })
      expect(status.ok()).toBe(true)
      const body = (await status.json()).data
      expect(body.connection.connected).toBe(true)
      expect(body.connection).not.toHaveProperty('password')
      for (const name of [
        'obs_connect',
        'obs_sync_start',
        'obs_sync_apply',
        'obs_sync_undo',
        'obs_sync_profile_save',
        'obs_sync_profile_apply',
        'obs_sync_profile_delete',
        'obs_sync_cancel',
        'obs_sync_signal',
      ]) {
        const res = await view.post(`/api/mixing/tools/${name}`, {
          data: { name: 'x', event: 'cancel' },
        })
        expect(res.status(), name).toBe(403)
      }
    } finally {
      await view.dispose()
    }
  })

  test('the test measures each camera within a frame and puts OBS back', async ({
    request,
  }) => {
    const started = await call<{
      status: string
      cameras: { name: string }[]
      audio: { name: string }
      page: { path: string }
      restore?: unknown
    }>(request, 'obs_sync_start')
    expect(started.cameras).toHaveLength(3)
    expect(started.audio.name).toBe('Mixer (X32 USB)')
    expect(started).not.toHaveProperty('restore')
    // The test scene is on program, only the mixer heard.
    expect(obs.program()).toBe(SYNC_SCENE)
    expect(input('Mic/Aux').muted).toBe(true)
    expect(input('Mixer (X32 USB)').muted).toBe(false)
    // A second test can't start meanwhile.
    const again = await request.post('/api/mixing/tools/obs_sync_start', {
      data: {},
    })
    expect(again.status()).toBe(409)
    await call(request, 'obs_sync_cancel')

    // Two frames from its place, as OBS may leave a sound whose offset is 0: it is measured where it belongs.
    input('Mixer (X32 USB)').playsAtMs = 2 * FRAME_MS
    const run = await measure(request)
    expect(input('Mixer (X32 USB)').syncOffsetMs).toBe(0)
    expect(run.status, run.error).toBe('measured')
    expect(Math.abs(delayOf(run.results, 'Stage wide') - 120)).toBeLessThan(
      NEAR_MS,
    )
    expect(Math.abs(delayOf(run.results, 'Close-up') - 100)).toBeLessThan(
      NEAR_MS,
    )
    expect(Math.abs(delayOf(run.results, 'Phone (NDI)') - 210)).toBeLessThan(
      NEAR_MS,
    )
    expect(run.summary[0]).toMatch(/picture \d+(\.\d)? ms after the sound/)
    // OBS is as it was.
    expect(obs.program()).toBe('Live')
    expect(obs.scenes.has(SYNC_SCENE)).toBe(false)
    expect(input('Mic/Aux').muted).toBe(false)
  })

  test('apply lines every camera up, a second test reads 0, undo puts it back', async ({
    request,
  }) => {
    const applied = await call<{
      applied: {
        audio: { offsetMs: number }
        cameras: { name: string; renderDelayMs: number }[]
      }
      before: { audio: { offsetMs: number } }
      savedProfile: string
    }>(request, 'obs_sync_apply', { saveAs: 'Sunday' })
    expect(applied.savedProfile).toBe('Sunday')
    expect(applied.before.audio.offsetMs).toBe(0)
    const offset = input('Mixer (X32 USB)').syncOffsetMs
    expect(Math.abs(offset - 210)).toBeLessThan(FRAME_MS)
    expect(ownDelay('Phone (NDI)')).toBe(0)
    expect(Math.abs(ownDelay('Stage wide') - 90)).toBeLessThan(FRAME_MS * 2)
    expect(Math.abs(ownDelay('Close-up') - 110)).toBeLessThan(FRAME_MS * 2)
    await savedInObs(obs)

    const second = await measure(request)
    expect(second.status, second.error).toBe('measured')
    for (const result of second.results) {
      expect(Math.abs(result.delayMs), result.name).toBeLessThan(FRAME_MS)
    }

    const undone = await call<{ what: string }>(request, 'obs_sync_undo')
    expect(undone.what).toContain('undo')
    expect(input('Mixer (X32 USB)').syncOffsetMs).toBe(0)
    expect(ownDelay('Stage wide')).toBe(0)
    expect(
      input('Stage wide').filters.some((f) => f.filterName === SYNC_FILTER),
    ).toBe(false)
    await savedInObs(obs)
  })

  test('a camera with a Render Delay of the user’s own: kept, and the sound waits for it', async ({
    request,
  }) => {
    const { filters } = input('Stage wide')
    filters.push({
      filterName: 'My delay',
      filterKind: 'gpu_delay',
      filterEnabled: true,
      filterSettings: { delay_ms: 300 },
    })
    expect((await measure(request)).status).toBe('measured')
    await call(request, 'obs_sync_apply')
    const second = await measure(request)
    expect(second.status, second.error).toBe('measured')
    for (const result of second.results) {
      expect(Math.abs(result.delayMs), result.name).toBeLessThan(FRAME_MS)
    }
    expect(ownDelay('Stage wide')).toBe(0)
    expect(filters.map((f) => f.filterSettings.delay_ms)).toEqual([300])

    await call(request, 'obs_sync_undo')
    filters.pop()
  })

  test('one test lines up the mixer’s sound by both its ways into OBS', async ({
    request,
  }) => {
    const mix = 'Church Hub · Broadcast mix'
    const answer = await request.get('/api/livestream/obs/status')
    const madeBy = answer.headers()['x-church-hub-database']
    expect(madeBy).toBeTruthy()
    obs.inputs.push({
      inputName: mix,
      inputKind: 'ffmpeg_source',
      // As this Church Hub makes it: another one's stops the test (second-church-hub-obs).
      settings: { is_local_file: false, church_hub: madeBy },
      muted: false,
      syncOffsetMs: 0,
      filters: [],
      audio: true,
      mixer: true,
      laterMs: 230,
    })
    obs.scenes
      .get('Live')
      ?.push({ sceneItemId: 900, sourceName: mix, enabled: true })
    input('Mixer (X32 USB)').muted = true
    try {
      const first = await measureBoth(request, () => {
        expect(input('Mixer (X32 USB)').muted).toBe(false)
        expect(input(mix).muted).toBe(true)
      })
      expect(first.status, first.error).toBe('measured')
      expect(first.other).toMatchObject({ name: 'Mixer (X32 USB)' })
      expect(first.other?.problem).toBeUndefined()
      expect(input('Mixer (X32 USB)').muted, 'OBS is put back').toBe(true)
      expect(input(mix).muted, 'OBS is put back').toBe(false)

      await call(request, 'obs_sync_apply')
      expect(Math.abs(input(mix).syncOffsetMs - -20)).toBeLessThan(FRAME_MS)
      expect(
        Math.abs(input('Mixer (X32 USB)').syncOffsetMs - 210),
      ).toBeLessThan(FRAME_MS)

      const again = await measureBoth(request, () => undefined)
      for (const result of again.results) {
        expect(Math.abs(result.delayMs), result.name).toBeLessThan(FRAME_MS)
      }
      expect(
        Math.abs(
          (again.plan.other?.toMs ?? Number.NaN) -
            input('Mixer (X32 USB)').syncOffsetMs,
        ),
      ).toBeLessThan(FRAME_MS)

      await call(request, 'obs_sync_undo')
      expect(input(mix).syncOffsetMs).toBe(0)
      expect(input('Mixer (X32 USB)').syncOffsetMs).toBe(0)
    } finally {
      input('Mixer (X32 USB)').muted = false
      obs.scenes.get('Live')?.pop()
      obs.inputs.pop()
    }
  })

  test('profiles: saved per scene, applied, deleted', async ({ request }) => {
    const intro = await call<{
      name: string
      scene: string
      cameras: { name: string }[]
    }>(request, 'obs_sync_profile_save', { name: 'Intro', scene: 'Intro' })
    expect(intro.scene).toBe('Intro')
    expect(intro.cameras.map((c) => c.name)).toEqual(['Stage wide'])

    const list = await call<{ name: string; scene: string | null }[]>(
      request,
      'obs_sync_profile_list',
    )
    // Another spec file's may be there too.
    expect(list.map((p) => p.name)).toEqual(
      expect.arrayContaining(['Intro', 'Sunday']),
    )

    const put = await call<{
      before: { audio: { offsetMs: number } }
      applied: { audio: { offsetMs: number } }
    }>(request, 'obs_sync_profile_apply', { name: 'sunday' })
    expect(put.before.audio.offsetMs).toBe(0)
    expect(Math.abs(put.applied.audio.offsetMs - 210)).toBeLessThan(FRAME_MS)
    expect(Math.abs(input('Mixer (X32 USB)').syncOffsetMs - 210)).toBeLessThan(
      FRAME_MS,
    )
    await call(request, 'obs_sync_undo')
    expect(input('Mixer (X32 USB)').syncOffsetMs).toBe(0)

    expect(
      await call(request, 'obs_sync_profile_delete', { name: 'Intro' }),
    ).toEqual({ deleted: 'Intro' })
    const unknown = await request.post(
      '/api/mixing/tools/obs_sync_profile_delete',
      { data: { name: 'Intro' } },
    )
    expect(unknown.status()).toBe(400)
  })

  test('a scene’s test measures only its cameras; cancel puts OBS back', async ({
    request,
  }) => {
    const started = await call<{ cameras: { name: string }[] }>(
      request,
      'obs_sync_start',
      { scene: 'Intro' },
    )
    expect(started.cameras.map((c) => c.name)).toEqual(['Stage wide'])
    const cancelled = await call<{ status: string }>(request, 'obs_sync_cancel')
    expect(cancelled.status).toBe('cancelled')
    expect(obs.program()).toBe('Live')
    expect(obs.scenes.has(SYNC_SCENE)).toBe(false)
    const late = await request.post('/api/mixing/tools/obs_sync_signal', {
      data: { event: 'ready' },
    })
    expect(late.status()).toBe(409)
  })

  test('the test refuses while OBS is live, unless allowed', async ({
    request,
  }) => {
    obs.setStreaming(true)
    try {
      const refused = await request.post('/api/mixing/tools/obs_sync_start', {
        data: {},
      })
      expect(refused.status()).toBe(409)
      expect((await refused.json()).error).toContain('OBS is live')
      await call(request, 'obs_sync_start', { allowWhileStreaming: true })
      await call(request, 'obs_sync_cancel')
    } finally {
      obs.setStreaming(false)
    }
  })

  test('a phone runs the test from Church Hub’s own flash page', async ({
    request,
  }) => {
    const started = await call<{ page: { path: string; network: string[] } }>(
      request,
      'obs_sync_start',
      { cameras: ['Close-up'] },
    )
    expect(started.page.path).toMatch(/^\/obs-sync\/[\w-]+\/$/)
    // A phone has no session: the token is its key.
    const phone = await viewer()
    try {
      const page = await phone.get(started.page.path, {
        headers: { 'Accept-Language': 'ro-RO' },
      })
      expect(page.status()).toBe(200)
      expect(page.headers()['content-security-policy']).toContain(
        "connect-src 'self'",
      )
      expect(await page.text()).toContain('Test de sincronizare a camerelor')

      const ready = await phone.post(`${started.page.path}ready`, { data: {} })
      expect(ready.ok(), await ready.text()).toBe(true)
      expect((await ready.json()).pattern.beepHz).toBe(1000)
      expect(
        (await phone.post(`${started.page.path}done`, { data: {} })).ok(),
      ).toBe(true)
      await ended(request)
      const state = await (await phone.get(`${started.page.path}state`)).json()
      expect(state.status).toBe('measured')
      expect(state.cameras[0].name).toBe('Close-up')
      expect(Math.abs(state.cameras[0].delayMs - 100)).toBeLessThan(FRAME_MS)

      const wrong = await phone.get('/obs-sync/not-the-token-at-all/')
      expect(wrong.status()).toBe(404)
    } finally {
      await phone.dispose()
    }
  })

  test('OBS going away mid-recording fails the test; OBS is put back when it returns', async ({
    request,
  }) => {
    test.setTimeout(60_000)
    await call(request, 'obs_sync_start', { cameras: ['Close-up'] })
    await call(request, 'obs_sync_signal', { event: 'ready' })
    expect(obs.program()).toBe(SYNC_SCENE)
    expect(obs.recording()).toBe(true)

    obs.dropClients()
    await expect
      .poll(
        async () =>
          (await call<{ status: string }>(request, 'obs_sync_status')).status,
      )
      .toBe('failed')
    // Livestream connects again by itself; the test's changes go then.
    await expect.poll(() => obs.recording(), { timeout: 30_000 }).toBe(false)
    await expect.poll(() => obs.program(), { timeout: 30_000 }).toBe('Live')
    // The test scene goes last; OBS stays held (409) until it is all back.
    await expect.poll(() => obs.scenes.has(SYNC_SCENE)).toBe(false)
    await expect
      .poll(async () => {
        const res = await request.post('/api/mixing/tools/obs_sync_start', {
          data: { cameras: ['Close-up'] },
        })
        return res.ok() ? (await res.json()).data.status : res.status()
      })
      .toBe('waiting')
    await call(request, 'obs_sync_cancel')
  })

  test('the test scene is never followed; the scene OBS goes back to is', async ({
    request,
    baseURL,
  }) => {
    // The mixer's automations follow the scenes: one mutes a voice for each.
    const mutes = (scene: string, number: number) =>
      saveMixerAutomation(request, {
        trigger: { kind: 'scene', scenes: [scene] },
        values: [
          { target: { kind: 'channel', number }, param: 'on', value: false },
        ],
      })
    const isOn = async (number: number) =>
      (await (await request.get('/api/mixing/state')).json()).data.channels[
        number - 1
      ].on as boolean
    await connectFreshPracticeMixer(request)
    await mutes(SYNC_SCENE, 14)
    await mutes('Live', 15)
    const ws = listen(baseURL as string)
    await ws.opened
    try {
      await call(request, 'obs_sync_start', { cameras: ['Close-up'] })
      expect(obs.program()).toBe(SYNC_SCENE)
      expect(await isOn(14)).toBe(true)
      await call(request, 'obs_sync_cancel')
      expect(obs.program()).toBe('Live')
      await expect.poll(() => ws.scenes().at(-1)).toBe('Live')
      expect(ws.scenes()).not.toContain(SYNC_SCENE)
      // The mixer follows the scene OBS went back to, never the test's.
      await expect.poll(() => isOn(15)).toBe(false)
      expect(await isOn(14)).toBe(true)
    } finally {
      ws.socket.close()
      await clearMixerAutomations(request)
      await request.post('/api/mixing/disconnect')
    }
  })

  test('presenting during a test switches no OBS scene', async ({
    request,
  }) => {
    const sceneName = `E2E Sync hold ${Date.now()}`
    const created = await request.post('/api/livestream/obs/scenes', {
      data: { sceneName },
    })
    expect(created.status()).toBe(201)
    const scene = (await created.json()).data as { id: number }
    await request.put(`/api/livestream/obs/scenes/${scene.id}`, {
      data: { contentTypes: ['announcement'] },
    })
    // The first scene for a content type wins: the default ones go after it.
    const listed = (
      await (await request.get('/api/livestream/obs/scenes')).json()
    ).data as { id: number }[]
    await request.put('/api/livestream/obs/scenes/reorder', {
      data: {
        sceneIds: [
          scene.id,
          ...listed.map((s) => s.id).filter((id) => id !== scene.id),
        ],
      },
    })
    await request.put('/api/livestream/obs/scene-automation', {
      data: { enabled: true },
    })
    const switches = () =>
      obs.requests.filter(
        (r) =>
          r.requestType === 'SetCurrentProgramScene' &&
          r.requestData.sceneName === sceneName,
      ).length
    const announce = async () => {
      const shown = await request.post(
        '/api/presentation/temporary-announcement',
        { data: { content: '<p>E2E sync hold</p>' } },
      )
      expect(shown.ok()).toBe(true)
    }
    try {
      await call(request, 'obs_sync_start', { cameras: ['Close-up'] })
      await announce()
      // Scene automation runs after the answer: give it time to (not) switch.
      await new Promise((resolve) => setTimeout(resolve, 1500))
      expect(switches()).toBe(0)
      expect(obs.program()).toBe(SYNC_SCENE)
      await call(request, 'obs_sync_cancel')
      expect(obs.program()).toBe('Live')

      // After the test the same content switches as usual.
      await request.post('/api/presentation/clear-temporary')
      await announce()
      await expect.poll(switches).toBe(1)
    } finally {
      await request.post('/api/presentation/clear-temporary')
      await request.put('/api/livestream/obs/scene-automation', {
        data: { enabled: false },
      })
      await request.delete(`/api/livestream/obs/scenes/${scene.id}`)
    }
  })

  test('only mixing.control sees the flash page’s token', async ({
    request,
  }) => {
    await call(request, 'obs_sync_start', { cameras: ['Close-up'] })
    const view = await viewer()
    try {
      const status = (
        await (
          await view.post('/api/mixing/tools/obs_status', { data: {} })
        ).json()
      ).data
      const waiting = (
        await (
          await view.post('/api/mixing/tools/obs_sync_status', { data: {} })
        ).json()
      ).data
      for (const run of [status.lastTest, waiting]) {
        expect(run.status).toBe('waiting')
        expect(run).not.toHaveProperty('token')
        expect(run).not.toHaveProperty('page')
      }
      expect(JSON.stringify([status, waiting])).not.toContain('/obs-sync/')

      const own = await call<{
        lastTest: { id: string; token: string; page: { path: string } }
      }>(request, 'obs_status')
      expect(own.lastTest.page.path).toBe(`/obs-sync/${own.lastTest.token}/`)
      // The test's id, which viewers see, opens nothing.
      expect((await view.get(`/obs-sync/${own.lastTest.id}/`)).status()).toBe(
        404,
      )
    } finally {
      await view.dispose()
      await call(request, 'obs_sync_cancel')
    }
  })
})
