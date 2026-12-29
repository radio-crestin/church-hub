import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { rawRequest } from './helpers/raw-request'

/**
 * The church network, with no encryption (CH-443): another device's plain
 * http request gets the app's own files, how to open the encrypted link, and
 * what a livestream screen draws; everything else is refused, whoever sends
 * it. The same requests over https are answered as anywhere. A sign-in seen
 * in the open never opens a terminal after.
 *
 * `request` is the super admin on the church computer.
 */

const SECRET_NEXT = 'The words of the slide that comes next'
const ON_SCREEN = 'The words on the screen'

/** What the door answers in the open beside the livestream screen's reads. */
const DOOR = [
  'GET /api/direct-link',
  'POST /api/direct-link/moves/{code}',
  // To the page that signs in inside the encrypted link.
  'GET /api/auth/user/{token}',
]

/** What OBS's livestream screen reads. */
const STREAM = [
  'GET /api/presentation/state',
  'GET /api/presentation/highlights',
  'GET /api/livestream/obs/scenes',
  'GET /api/auth/me',
  'GET /api/screens/{id}',
  'GET /api/slide-templates/{id}',
  'GET /api/bible/next-verse/{verseId}',
  'GET /api/media/backgrounds/{id}',
  'GET /api/media/theme-backgrounds/{file}',
  'GET /api/screen-share/stream',
]

/** A request another device sends with no encryption. */
const open = (
  path: string,
  options: Omit<Parameters<typeof rawRequest>[2], 'open'> = {},
) => rawRequest(lanBaseUrl(), path, { ...options, open: true })

/**
 * The sign-in of a new account that may do nearly everything. Never the
 * administrator's own: one sent in the open is only half a sign-in after.
 */
async function strongToken(request: APIRequestContext): Promise<string> {
  const created = await request.post('/api/users', {
    data: {
      name: `E2E door ${Date.now()}-${Math.random()}`,
      permissions: [
        'users.view',
        'settings.view',
        'settings.edit',
        'songs.view',
        'songs.delete',
        'displays.view',
        'control_room.view',
        'control_room.control',
      ],
    },
  })
  return (await created.json()).data.token
}

/** Every operation of the API, as the OpenAPI spec lists them. */
async function operations(request: APIRequestContext): Promise<string[]> {
  const spec = (await (await request.get('/api/openapi.json')).json()) as {
    paths: Record<string, Record<string, unknown>>
  }
  return Object.entries(spec.paths).flatMap(([path, methods]) =>
    Object.keys(methods)
      .filter((method) => /^(get|post|put|patch|delete)$/.test(method))
      .map((method) => `${method.toUpperCase()} ${path}`),
  )
}

test('every address refuses an unencrypted request from another device, whoever is signed in on it', async ({
  request,
}) => {
  const token = await strongToken(request)
  const listed = await operations(request)
  expect(listed.length).toBeGreaterThan(300)
  // The page itself, the same for every church: what any other address gives.
  const page = (await open('/')).body
  const answered: string[] = []
  await Promise.all(
    listed.map(async (operation) => {
      const [method, path] = operation.split(' ') as [string, string]
      const response = await open(path.replace(/\{[^}]+\}/g, '1'), {
        method,
        headers: {
          'X-User-Auth': token,
          Cookie: `user_auth=${token}`,
          'Content-Type': 'application/json',
        },
        ...(method !== 'GET' && { body: '{}' }),
      })
      const isRefused =
        response.status === 403 &&
        JSON.parse(response.body).error === 'encrypted_only'
      if (!isRefused && response.body !== page) answered.push(operation)
    }),
  )
  // A read of the livestream screen, or the door's own answers: nothing else.
  expect(
    answered.filter(
      (operation) => ![...DOOR, ...STREAM, 'GET /health'].includes(operation),
    ),
  ).toEqual([])
})

test('a sign-in, a password and a control sent with no encryption do nothing', async ({
  request,
}) => {
  const userId = await createUser(request, ['control_room.control'])
  const login = await open('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, password: 'e2e-agents-123' }),
  })
  expect(login.status).toBe(403)
  expect(login.headers['set-cookie']).toBeUndefined()

  await request.post('/api/presentation/clear-temporary')
  const before = await (await request.get('/api/presentation/state')).json()
  const stop = await open('/api/presentation/temporary-song', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-User-Auth': await strongToken(request),
    },
    body: JSON.stringify({ songId: 1, slideIndex: 0 }),
  })
  expect(stop.status).toBe(403)
  const after = await (await request.get('/api/presentation/state')).json()
  expect(after.data.temporaryContent).toEqual(before.data.temporaryContent)
})

test('over https the same sign-in works', async ({ request }) => {
  const token = await strongToken(request)
  const { body } = await open('/api/direct-link')
  expect(JSON.parse(body).data.httpsPort).toBeGreaterThan(0)
  // rawRequest goes to that port when it isn't told to stay in the open.
  const songs = await rawRequest(lanBaseUrl(), '/api/songs?limit=1', {
    headers: { 'X-User-Auth': token },
  })
  expect(songs.status).toBe(200)
})

test.describe('the livestream screen for OBS', () => {
  test.describe.configure({ mode: 'serial' })
  let screenId = 0
  let songId = 0

  test.beforeAll(async ({ baseURL }) => {
    const admin = await playwrightRequest.newContext({
      baseURL,
    })
    const screen = await admin.post('/api/screens', {
      data: { name: `OBS ${Date.now()}`, type: 'livestream' },
    })
    screenId = (await screen.json()).data.id
    const song = await admin.post('/api/songs', {
      data: {
        title: `Open stream ${Date.now()}`,
        slides: [
          { content: ON_SCREEN, sortOrder: 0 },
          { content: SECRET_NEXT, sortOrder: 1 },
        ],
      },
    })
    songId = (await song.json()).data.id
    await admin.post('/api/presentation/temporary-song', {
      data: { songId, slideIndex: 0 },
    })
    await admin.dispose()
  })

  test.afterAll(async ({ baseURL }) => {
    const admin = await playwrightRequest.newContext({
      baseURL,
    })
    await admin.post('/api/presentation/clear-temporary')
    await admin.delete(`/api/screens/${screenId}`)
    await admin.delete(`/api/songs/${songId}`)
    await admin.dispose()
  })

  test('is read with no encryption: what is on it now, never what comes next', async () => {
    const screen = await open(`/api/screens/${screenId}`)
    expect(screen.status).toBe(200)
    const state = await open('/api/presentation/state')
    expect(state.status).toBe(200)
    expect(state.body).toContain(ON_SCREEN)
    expect(state.body).not.toContain(SECRET_NEXT)
  })

  test('is the only screen read so, and who asks is nobody', async ({
    request,
  }) => {
    const { data } = await (await request.get('/api/screens')).json()
    const others = (data as { id: number; type: string }[]).filter(
      ({ type }) => type !== 'livestream',
    )
    expect(others.length).toBeGreaterThan(0)
    for (const { id } of others) {
      expect((await open(`/api/screens/${id}`)).status).toBe(404)
    }
    const me = await open('/api/auth/me', {
      headers: { 'X-User-Auth': await strongToken(request) },
    })
    expect(JSON.parse(me.body).data).toBeNull()
  })

  test('its live updates carry the stream alone, and take no command', async ({
    request,
  }) => {
    const socket = new WebSocket(
      `${lanBaseUrl().replace('http', 'ws').replace('church-hub-lan.test', '127.0.0.1')}/ws?token=${await strongToken(request)}`,
    )
    const heard: string[] = []
    socket.onmessage = (event) => heard.push(String(event.data))
    await new Promise<void>((resolve, reject) => {
      socket.onopen = () => resolve()
      socket.onerror = () => reject(new Error('The socket did not open'))
    })
    try {
      for (const type of ['clear_slide', 'next_slide', 'navigate_temporary']) {
        socket.send(JSON.stringify({ type, payload: { direction: 'next' } }))
      }
      // Then a change made on the computer: heard, so the commands were too.
      await request.put('/api/presentation/highlights', {
        data: { highlights: [] },
      })
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
      await expect.poll(() => heard.join()).toContain(ON_SCREEN)
      expect(heard.join()).not.toContain(SECRET_NEXT)
      const now = await (await request.get('/api/presentation/state')).json()
      expect(now.data.temporaryContent.data.currentSlideIndex).toBe(0)
      expect(now.data.isHidden).toBe(false)
    } finally {
      socket.close()
    }
  })
})

test('a sign-in seen in the open goes on working, but never opens a terminal nor makes another sign-in', async ({
  request,
}) => {
  const userId = await createUser(request, [
    'mixing.view',
    'mixing.terminals_watch',
    'users.view',
  ])
  const token = await loginToken(lanBaseUrl(), userId)
  const call = (path: string, method = 'GET', body?: object) =>
    rawRequest(lanBaseUrl(), path, {
      method,
      headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    })
  const terminals = '/api/mixing/terminals'
  const beforeRead = await call(terminals)

  // Any address does: whoever listens on the network has the token now.
  await open('/songs', { headers: { Cookie: `user_auth=${token}` } })

  expect(JSON.parse((await call('/api/auth/me')).body).data.id).toBe(userId)
  const refused = await call(terminals)
  expect(refused.status).toBe(403)
  expect(refused.body).toContain('new_code_needed')
  expect(beforeRead.body).not.toContain('new_code_needed')
  const code = await call('/api/direct-link/codes', 'POST', { userId })
  expect(code.status).toBe(403)
})
