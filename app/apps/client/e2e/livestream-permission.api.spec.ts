import { type APIRequestContext, expect, test } from '@playwright/test'

import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { rawRequest } from './helpers/raw-request'

/**
 * The Livestream page's permission, `livestream.use`, opens it and runs it:
 * it switches OBS's scene. The control room (`control_room.control`) still
 * switches scenes too, as a program does. settings.view, which used to open
 * the page, no longer does, and OBS's setup stays `settings.edit`.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

let obs: MockObs
let savedObsConfig: { host: string; port: number }
const createdUsers: number[] = []

async function tokenFor(request: APIRequestContext, permissions: string[]) {
  const res = await request.post('/api/users', {
    data: { name: `E2E livestream ${Date.now()}`, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  createdUsers.push(data.user.id)
  return data.token as string
}

/** A request as `token`'s user alone: the fixture's admin cookie would win. */
function asUser(
  baseURL: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
) {
  return rawRequest(baseURL, path, {
    method,
    headers: {
      'X-User-Auth': token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

async function currentScene(request: APIRequestContext) {
  const res = await request.get('/api/livestream/obs/status')
  return (await res.json()).data.currentScene as string | null
}

test.describe('Livestream needs its own permission', () => {
  test.beforeAll(async ({ request }) => {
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
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    await obs?.close()
    await request.put('/api/livestream/obs/config', {
      data: { host: savedObsConfig.host, port: savedObsConfig.port },
    })
    for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  })

  test('livestream.use and the control room switch the scene', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const page = await tokenFor(request, ['livestream.use'])
    const controlRoom = await tokenFor(request, ['control_room.control'])

    const byPage = await asUser(
      base,
      page,
      'POST',
      '/api/livestream/obs/scene/E2E%20Page',
    )
    expect(byPage.status).toBe(200)
    await expect.poll(() => currentScene(request)).toBe('E2E Page')

    const byControlRoom = await asUser(
      base,
      controlRoom,
      'POST',
      '/api/livestream/obs/scene/E2E%20Control%20room',
    )
    expect(byControlRoom.status).toBe(200)
    await expect.poll(() => currentScene(request)).toBe('E2E Control room')

    // The page reads the stream, but OBS's setup is the settings'.
    const status = await asUser(base, page, 'GET', '/api/livestream/obs/status')
    expect(status.status).toBe(200)
    const setup = await asUser(
      base,
      page,
      'PUT',
      '/api/livestream/obs/config',
      {
        host: '127.0.0.1',
        port: obs.port,
      },
    )
    expect(setup.status).toBe(403)
  })

  test('settings.view no longer switches it', async ({ request, baseURL }) => {
    const settings = await tokenFor(request, ['settings.view'])
    const before = await currentScene(request)
    const res = await asUser(
      baseURL as string,
      settings,
      'POST',
      '/api/livestream/obs/scene/E2E%20Settings',
    )
    expect(res.status).toBe(403)
    expect(await currentScene(request)).toBe(before)
  })
})
