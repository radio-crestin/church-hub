import { readFileSync } from 'node:fs'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { JPEG_FIXTURE } from './helpers/background-media'
import { FakeWebPageApp } from './helpers/fake-web-page-app'
import { LAN_HOST, lanBaseUrl } from './helpers/lan-address'
import { createUser, loginToken } from './helpers/mixing-user'
import { openSocket } from './helpers/open-socket'
import { rawRequest } from './helpers/raw-request'
import { postFrame, startShare, stopShare } from './helpers/screenShare'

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

/** A picture one can tell by its words, which follow the JPEG's end. */
const marked = (words: string) =>
  Buffer.concat([readFileSync(JPEG_FIXTURE), Buffer.from(words)])

/** Watches an MJPEG stream; from another device with no encryption, unless said. */
async function watch(
  path: string,
  base = lanBaseUrl().replace(LAN_HOST, '127.0.0.1'),
  headers: Record<string, string> = {},
) {
  const stop = new AbortController()
  const response = await fetch(`${base}${path}`, {
    headers,
    signal: stop.signal,
  })
  expect(response.status, path).toBe(200)
  let seen = ''
  let ended = false
  const reader = response.body?.getReader()
  const read = async (): Promise<void> => {
    const piece = await reader?.read()
    if (!piece?.value) return
    seen += Buffer.from(piece.value).toString('latin1')
    return read()
  }
  void read()
    .catch(() => {})
    .finally(() => {
      ended = true
    })
  return { seen: () => seen, ended: () => ended, stop: () => stop.abort() }
}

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

  test('draws a web page while it is on the screens: its picture alone, never the page', async ({
    request,
    baseURL,
  }) => {
    const app = new FakeWebPageApp()
    app.title = 'Camp sign-ups'
    app.picture = readFileSync(JPEG_FIXTURE)
    await app.link(baseURL as string)
    const post = async (path: string, data: object = {}) =>
      (await (await request.post(path, { data })).json()).data
    try {
      const { id } = await post('/api/web-pages/open', {
        address: 'camp.test/2027',
      })
      const picture = `/api/web-pages/${id}/stream.mjpg`
      await expect
        .poll(async () => {
          const { data } = await (await request.get('/api/web-pages')).json()
          return (data.pages as { id: string; status: string }[]).find(
            (page) => page.id === id,
          )?.status
        })
        .toBe('ready')
      // The operator may be signing in on it: not on the stream yet.
      expect((await open(picture)).status).toBe(403)

      await post(`/api/web-pages/${id}/show`)
      const state = await open('/api/presentation/state')
      expect(state.body).toContain(id)
      expect(state.body).not.toContain('Camp sign-ups')
      const shown = await fetch(
        `${lanBaseUrl().replace('church-hub-lan.test', '127.0.0.1')}${picture}`,
      )
      expect(shown.status).toBe(200)
      const reader = shown.body?.getReader()
      expect((await reader?.read())?.value?.length).toBeGreaterThan(0)
      await reader?.cancel()
      for (const [method, path] of [
        ['GET', '/api/web-pages'],
        ['GET', `/api/web-pages/${id}/input`],
        ['POST', `/api/web-pages/${id}/close`],
      ]) {
        expect((await open(path as string, { method })).status, path).toBe(403)
      }

      await post('/api/presentation/temporary-song', { songId, slideIndex: 0 })
      expect((await open(picture)).status).toBe(403)
    } finally {
      app.unlink()
    }
  })

  test('never draws a shared screen while it is hidden, nor what it showed meanwhile', async ({
    request,
  }) => {
    const share = await startShare(request)
    const post = (path: string) => request.post(path, { data: {} })
    const picture = '/api/screen-share/stream.mjpg'
    try {
      await postFrame(request, share, marked('shown at first'))
      const watcher = await watch(picture)
      await expect.poll(watcher.seen).toContain('shown at first')

      await post('/api/presentation/clear')
      await expect.poll(watcher.ended).toBe(true)
      await postFrame(request, share, marked('while it was hidden'))
      expect((await open(picture)).status).toBe(403)

      await post('/api/presentation/show')
      const again = await watch(picture)
      await postFrame(request, share, marked('shown again'))
      await expect.poll(again.seen).toContain('shown again')
      for (const seen of [watcher.seen(), again.seen()]) {
        expect(seen).not.toContain('while it was hidden')
      }
      again.stop()
    } finally {
      await stopShare(request)
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
    }
  })

  test('begins a web page with a picture from after it went up, not the operator’s last', async ({
    request,
    baseURL,
  }) => {
    const app = new FakeWebPageApp()
    app.picture = marked('the operator signs in')
    await app.link(baseURL as string)
    const { cookies } = await request.storageState()
    const cookie = cookies
      .map(({ name, value }) => `${name}=${value}`)
      .join('; ')
    try {
      const opened = await request.post('/api/web-pages/open', {
        data: { address: 'camp.test/2027' },
      })
      const { id } = (await opened.json()).data as { id: string }
      const picture = `/api/web-pages/${id}/stream.mjpg`
      const operator = await watch(picture, baseURL as string, { cookie })
      await expect.poll(operator.seen).toContain('the operator signs in')
      operator.stop()

      app.picture = null
      await request.post(`/api/web-pages/${id}/show`, { data: {} })
      const stream = await watch(picture)
      app.picture = marked('on the stream')
      await expect.poll(stream.seen).toContain('on the stream')
      expect(stream.seen()).not.toContain('the operator signs in')
      stream.stop()
    } finally {
      app.unlink()
      await request.post('/api/presentation/temporary-song', {
        data: { songId, slideIndex: 0 },
      })
    }
  })

  test('its live updates carry the stream alone, and take no command', async ({
    request,
    baseURL,
  }) => {
    const { cookies } = await request.storageState()
    const adminToken = cookies.find(({ name }) => name === 'user_auth')?.value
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

      // A look being drawn for another screen stays off it.
      const { data: templates } = await (
        await request.get('/api/slide-templates')
      ).json()
      const { data: screen } = JSON.parse(
        (await open(`/api/screens/${screenId}`)).body,
      )
      const other = (templates as { id: number }[]).find(
        ({ id }) =>
          id !== screen.templateId &&
          !Object.values(screen.sceneTemplates ?? {}).includes(id),
      ) as { id: number }
      const editor = await openSocket(baseURL as string, adminToken)
      const draft = (templateId: number, mark: string) =>
        editor.send({
          type: 'slide_template_preview',
          payload: { templateId, screenId, design: { mark } },
        })
      draft(other.id, 'not on the stream')
      draft(screen.templateId, 'on the stream')
      await expect.poll(() => heard.join()).toContain('on the stream')
      expect(heard.join()).not.toContain('not on the stream')
      editor.close()
    } finally {
      socket.close()
    }
  })
})

test('a password sent from another device opens no terminal: it may have been read before the network was encrypted', async ({
  request,
}) => {
  const userId = await createUser(request, ['mixing.terminals_watch'])
  const terminalsWith = async (token: string) =>
    (
      await rawRequest(lanBaseUrl(), '/api/mixing/terminals', {
        headers: { 'X-User-Auth': token },
      })
    ).status
  expect(await terminalsWith(await loginToken(lanBaseUrl(), userId))).toBe(403)
  for (const keep of ['app', 'page']) {
    const login = await rawRequest(lanBaseUrl(), '/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, password: 'e2e-agents-123', keep }),
    })
    expect(login.status).toBe(200)
    expect(await terminalsWith(JSON.parse(login.body).token), keep).toBe(403)
  }
  // The account's own sign-in, which a new code carries, does open them.
  const { data } = await (await request.get('/api/users')).json()
  const { token } = (data as { id: number; token: string }[]).find(
    ({ id }) => id === userId,
  ) as { token: string }
  expect(await terminalsWith(token)).toBe(200)
})

test('a page left open there from before is told to load again: every answer in the open names another database, always the same', async ({
  request,
}) => {
  const databaseOf = (headers: Record<string, unknown>) =>
    headers['x-church-hub-database']
  const own = databaseOf((await request.get('/api/auth/me')).headers())
  const named = await Promise.all(
    ['/api/songs', '/api/screens/1', '/api/presentation/state', '/health'].map(
      async (path) => databaseOf((await open(path)).headers),
    ),
  )
  expect(new Set(named).size).toBe(1)
  expect(named[0]).toBeTruthy()
  expect(named[0]).not.toBe(own)
  // Inside the link, or over https, it is the computer's own.
  const encrypted = await rawRequest(lanBaseUrl(), '/api/auth/me')
  expect(databaseOf(encrypted.headers)).toBe(own)
})

test('a sign-in seen in the open goes on working, but never opens a terminal nor makes another sign-in', async ({
  request,
  baseURL,
}) => {
  const userId = await createUser(request, [
    'mixing.view',
    'mixing.terminals_watch',
    'users.view',
  ])
  // On the computer itself: the account's own sign-in, which opens them.
  const token = await loginToken(baseURL as string, userId)
  const call = (path: string, method = 'GET', body?: object) =>
    rawRequest(lanBaseUrl(), path, {
      method,
      headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    })
  const terminals = '/api/mixing/terminals'
  expect((await call(terminals)).status).toBe(200)

  // Any address does: whoever listens on the network has the token now.
  await open('/songs', { headers: { Cookie: `user_auth=${token}` } })

  expect(JSON.parse((await call('/api/auth/me')).body).data.id).toBe(userId)
  const refused = await call(terminals)
  expect(refused.status).toBe(403)
  expect(refused.body).toContain('new_code_needed')
  const code = await call('/api/direct-link/codes', 'POST', { userId })
  expect(code.status).toBe(403)
})
