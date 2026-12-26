import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  pauseAutomations,
  readAutomation,
  readAutomations,
  readRuns,
  switchAutomation,
} from './helpers/automations'
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * What Church Hub did by itself before the Automations page is on it, kept
 * where its own settings are: a presentation's start, the scene for a kind of
 * content, the settings that act alone. A switch and a pause hold each back
 * without losing what was set, one set up as off never runs, and each kind
 * asks for the permission its own settings ask for.
 */

type Request = APIRequestContext

const STAMP = Date.now()
const WELCOME = `E2E Bun venit ${STAMP}`
const SERMON = `E2E Predica ${STAMP}`

const presentations: number[] = []
const scenes: number[] = []
const createdUsers: number[] = []

async function createPresentation(request: Request, automation: unknown) {
  const res = await request.post('/api/schedules', {
    data: { title: `E2E Automations ${Date.now()}`, automation },
  })
  expect(res.ok()).toBe(true)
  const id = (await res.json()).data.id as number
  presentations.push(id)
  const item = await request.post(`/api/schedules/${id}/items`, {
    data: { slideType: 'announcement', slideContent: '<p>Bun venit!</p>' },
  })
  expect(item.ok()).toBe(true)
  return id
}

async function createScene(request: Request, sceneName: string) {
  const res = await request.post('/api/livestream/obs/scenes', {
    data: { sceneName },
  })
  expect(res.status()).toBe(201)
  const { id } = (await res.json()).data as { id: number }
  scenes.push(id)
  return id
}

/** The first scene of a content is the one that comes on: these go before the ones already there. */
async function putScenesFirst(request: Request, sceneIds: number[]) {
  const res = await request.get('/api/livestream/obs/scenes')
  const all = (await res.json()).data as { id: number }[]
  const others = all.map(({ id }) => id).filter((id) => !sceneIds.includes(id))
  const reorder = await request.put('/api/livestream/obs/scenes/reorder', {
    data: { sceneIds: [...sceneIds, ...others] },
  })
  expect(reorder.ok()).toBe(true)
}

async function selectScene(request: Request, sceneName: string) {
  const path = `/api/livestream/obs/scene/${encodeURIComponent(sceneName)}`
  expect((await request.post(path)).ok()).toBe(true)
}

async function live(request: Request): Promise<number | null> {
  const res = await request.get('/api/presentation/state')
  return (await res.json()).data?.temporaryContent?.data?.scheduleId ?? null
}

/** Nothing happens: the time it would take has passed, and nothing is on screen. */
async function expectNothingStarts(request: Request) {
  await new Promise((resolve) => setTimeout(resolve, 800))
  expect(await live(request)).toBeNull()
}

async function tokenFor(request: Request, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: { name: `E2E kinds ${permissions} ${Date.now()}`, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return data.token as string
}

test.describe.configure({ mode: 'serial' })

test.describe('Automations kept where their own settings are', () => {
  test.beforeAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    await createScene(request, WELCOME)
    await createScene(request, SERMON)
  })

  test.afterEach(async ({ request }) => {
    await pauseAutomations(request, ['scenes', 'presentations'], false)
    await request.post('/api/schedules/automation/stop')
    await request.post('/api/presentation/clear-temporary')
    for (const id of presentations.splice(0)) {
      await request.delete(`/api/schedules/${id}`)
    }
  })

  test.afterAll(async ({ request }) => {
    for (const id of scenes) {
      await request.delete(`/api/livestream/obs/scenes/${id}`)
    }
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test("a presentation's start is listed; off or paused it holds back, and keeps what was set", async ({
    request,
  }) => {
    const startTrigger = { event: 'scene_selected', sceneName: WELCOME }
    const id = await createPresentation(request, { startTrigger })
    const key = `presentation:start:${id}`
    expect(await readAutomation(request, key)).toMatchObject({
      type: 'presentations',
      enabled: true,
      paused: false,
      canChange: true,
      problems: [],
      what: {
        kind: 'presentationStart',
        scheduleId: id,
        trigger: startTrigger,
      },
    })

    await switchAutomation(request, key, false)
    expect(await readAutomation(request, key)).toMatchObject({ enabled: false })
    await selectScene(request, WELCOME)
    await expectNothingStarts(request)
    const kept = (await (await request.get(`/api/schedules/${id}`)).json()).data
    expect(kept.automation.startTrigger).toEqual(startTrigger)

    await switchAutomation(request, key, true)
    await pauseAutomations(request, ['presentations'], true)
    expect(await readAutomation(request, key)).toMatchObject({ paused: true })
    await selectScene(request, SERMON)
    await selectScene(request, WELCOME)
    await expectNothingStarts(request)

    await pauseAutomations(request, ['presentations'], false)
    await selectScene(request, SERMON)
    await selectScene(request, WELCOME)
    await expect.poll(() => live(request)).toBe(id)
    expect((await readRuns(request))[0]).toMatchObject({
      automations: [key],
      cause: { kind: 'scene', scene: WELCOME },
      result: { kind: 'presentationStarted' },
      changeGroup: null,
    })
  })

  test('one switched off before it is set never runs', async ({ request }) => {
    const id = await createPresentation(request, {})
    const key = `presentation:start:${id}`
    expect(await readAutomation(request, key)).toBeUndefined()
    await switchAutomation(request, key, false)
    const res = await request.post('/api/schedules', {
      data: {
        id,
        title: `E2E Automations ${STAMP}`,
        automation: {
          startTrigger: { event: 'scene_selected', sceneName: SERMON },
        },
      },
    })
    expect(res.ok()).toBe(true)
    expect(await readAutomation(request, key)).toMatchObject({ enabled: false })
    await selectScene(request, WELCOME)
    await selectScene(request, SERMON)
    await expectNothingStarts(request)

    // Only what could be set up later; and never on before it is.
    const put = (name: string, enabled: boolean) =>
      request.put(`/api/automations/items/${encodeURIComponent(name)}`, {
        data: { enabled },
      })
    expect((await put('presentation:start:999999999', false)).status()).toBe(
      404,
    )
    expect((await put(`presentation:rest:${id}`, false)).status()).toBe(404)
    expect((await put('contentScene:none', false)).status()).toBe(404)
    expect((await put(`presentation:stop:${id}`, true)).status()).toBe(404)
  })

  test('the scene for a kind of content is listed, and a second scene for it is told', async ({
    request,
  }) => {
    const contentTypes = (id: number, types: string[]) =>
      request.put(`/api/livestream/obs/scenes/${id}`, {
        data: { contentTypes: types },
      })
    const [welcome, sermon] = scenes as [number, number]
    const key = 'contentScene:announcement'
    const otherScenes = async () => {
      const problems = (await readAutomation(request, key))?.problems ?? []
      const others = problems.find(({ kind }) => kind === 'otherScenes')
      return (others as { scenes: string[] } | undefined)?.scenes ?? []
    }
    await putScenesFirst(request, [welcome, sermon])
    try {
      expect((await contentTypes(welcome, ['announcement'])).ok()).toBe(true)
      expect(await readAutomation(request, key)).toMatchObject({
        type: 'scenes',
        what: { kind: 'contentScene', content: 'announcement', scene: WELCOME },
      })
      expect(await otherScenes()).not.toContain(SERMON)
      expect((await contentTypes(sermon, ['announcement'])).ok()).toBe(true)
      expect(await readAutomation(request, key)).toMatchObject({
        what: { scene: WELCOME },
      })
      expect(await otherScenes()).toContain(SERMON)
    } finally {
      await contentTypes(welcome, [])
      await contentTypes(sermon, [])
    }
  })

  test("a setting that acts alone has its own setting's switch", async ({
    request,
  }) => {
    const was = (await readAutomation(request, 'songUpdates'))?.enabled
    expect(typeof was).toBe('boolean')
    const setting = async () =>
      (await readAutomation(request, 'songUpdates'))?.enabled
    await switchAutomation(request, 'songUpdates', !was)
    expect(await setting()).toBe(!was)
    await switchAutomation(request, 'songUpdates', was as boolean)
    expect(await setting()).toBe(was)
  })

  test('each kind is seen and changed with the permission its own settings ask for', async ({
    request,
    baseURL,
  }) => {
    const id = await createPresentation(request, { startOnAppStart: true })
    const key = `presentation:appStart:${id}`
    const as = async (
      token: string,
      method: string,
      path: string,
      body = {},
    ) => {
      const res = await fetch(`${baseURL}/api/automations${path}`, {
        method,
        headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify(body),
      })
      return { status: res.status, data: (await res.json()).data }
    }
    const put = (token: string, name: string) =>
      as(token, 'PUT', `/items/${encodeURIComponent(name)}`, { enabled: false })
    const pause = (token: string, type: string) =>
      as(token, 'PUT', '/paused', { types: [type], paused: true })

    const programs = await tokenFor(request, ['programs.view', 'programs.edit'])
    const seen = (await as(programs, 'GET', '')).data
    expect(
      new Set(seen.items.map((item: { type: string }) => item.type)),
    ).toEqual(new Set(['presentations']))
    expect((await put(programs, 'songUpdates')).status).toBe(403)
    expect((await put(programs, 'sync')).status).toBe(403)
    expect((await pause(programs, 'background')).status).toBe(403)
    expect((await pause(programs, 'scenes')).status).toBe(403)
    expect((await put(programs, key)).status).toBe(200)

    const reader = await tokenFor(request, ['programs.view', 'settings.view'])
    const list = (await as(reader, 'GET', '')).data
    expect(list.canPause).toEqual([])
    expect(
      list.items.every((item: { canChange: boolean }) => !item.canChange),
    ).toBe(true)
    expect((await put(reader, key)).status).toBe(403)
    expect((await pause(reader, 'presentations')).status).toBe(403)
  })

  test('from a phone the sync and the backups are neither seen nor changed', async ({
    request,
  }) => {
    expect(await readAutomation(request, 'sync')).toBeDefined()
    const token = await tokenFor(request, [
      'settings.view',
      'settings.edit',
      'programs.view',
      'programs.edit',
    ])
    const fromPhone = (method: string, path: string, body?: unknown) =>
      rawRequest(lanBaseUrl(), `/api/automations${path}`, {
        method,
        headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      })
    const listed = await fromPhone('GET', '')
    expect(listed.status).toBe(200)
    const { items, canPause } = JSON.parse(listed.body).data as Awaited<
      ReturnType<typeof readAutomations>
    >
    expect(items.map((item) => item.key)).not.toContain('sync')
    expect(items.map((item) => item.key)).toContain('songUpdates')
    expect(canPause).not.toContain('background')
    expect(
      (await fromPhone('PUT', '/items/sync', { enabled: false })).status,
    ).toBe(403)
    expect(
      (
        await fromPhone('PUT', '/paused', {
          types: ['background'],
          paused: true,
        })
      ).status,
    ).toBe(403)
  })
})
