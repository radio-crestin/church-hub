import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'
import { signedInUser } from './helpers/signed-in-user'
import { attach, ready, startShell, ticket } from './helpers/terminal-shell'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Terminals (CH-282): a shell in a PTY in the sidecar, watched over
 * /ws/terminal with a one-time ticket issued behind the terminal
 * permissions. It keeps running with nobody attached, a viewer that comes
 * back gets its scrollback, every viewer sees the same output, and a device
 * that isn't paired gets neither the list nor a socket. A terminal runs a
 * shell on this computer, so only an administrator starts one or types in
 * it (CH-290's rule): view rights see nothing, a `mixing.terminals_run`
 * account that isn't one watches read-only, and the agent token gets nothing.
 */

/**
 * What each test types, in the shell the server starts: PowerShell on
 * Windows, the person's POSIX shell elsewhere.
 */
const ON_WINDOWS = process.platform === 'win32'
const PRINT_SIZE = ON_WINDOWS
  ? '"$($Host.UI.RawUI.WindowSize.Height) $($Host.UI.RawUI.WindowSize.Width)"'
  : 'stty size'
const PRINT_ENV = ON_WINDOWS
  ? `"env[$env:PORT|$env:CHURCH_HUB_TEST_LAN_PORT|$env:NODE_ENV|$env:DATABASE_PATH]"; "home[$(if ($env:USERPROFILE) { 'set' })]"`
  : 'echo "env[${PORT-}|${CHURCH_HUB_TEST_LAN_PORT-}|${NODE_ENV-}|${DATABASE_PATH-}]" "home[${HOME:+set}]"'
const PRINT_TOKEN = ON_WINDOWS
  ? '$t = $env:CHURCH_HUB_AGENT_TOKEN; "token[$($t.Substring(0, 4))$($t.Substring($t.Length - 8))]"'
  : 'echo "token[${CHURCH_HUB_AGENT_TOKEN:0:4}${CHURCH_HUB_AGENT_TOKEN: -8}]"'

async function viewersOf(request: APIRequestContext, id: string) {
  const list = (await (await request.get('/api/mixing/terminals')).json()).data
    .terminals as { id: string; viewers: number }[]
  return list.find((terminal) => terminal.id === id)?.viewers
}

test.describe('Mixing terminals', () => {
  const started: string[] = []

  test.afterEach(async ({ request }) => {
    for (const id of started.splice(0)) {
      await request.delete(`/api/mixing/terminals/${id}`)
    }
  })

  test('a shell runs a command and its output comes back', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data
    expect(list.canRun).toBe(true)
    expect(list.terminals).toContainEqual(
      expect.objectContaining({ id, agent: 'shell', running: true }),
    )

    const viewer = await attach(baseURL as string, request, id)
    expect(viewer.hello).toMatchObject({ canInput: true, yours: true })
    await ready(viewer)
    viewer.type('echo church-$((6*7))-hub\r')
    await expect.poll(() => viewer.output).toContain('church-42-hub')
    viewer.socket.close()
  })

  test('it keeps running with nobody attached, and a viewer that comes back gets the scrollback', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const first = await attach(baseURL as string, request, id)
    await ready(first)
    first.type('sleep 1; echo later-$((5*5))\r')
    first.socket.close()
    await first.closed

    // Printed while nobody watched.
    await expect.poll(() => viewersOf(request, id)).toBe(0)
    await new Promise((resolve) => setTimeout(resolve, 2000))

    const again = await attach(baseURL as string, request, id)
    await expect.poll(() => again.output).toContain('ready-42')
    await expect.poll(() => again.output).toContain('later-25')

    // Resuming from where it left off sends only what came after.
    const resumed = await attach(baseURL as string, request, id, {
      from: String((again.hello?.offset ?? 0) + again.bytes),
    })
    expect(resumed.hello?.reset).toBe(false)
    expect(resumed.output).not.toContain('ready-42')
    again.socket.close()
    resumed.socket.close()
  })

  test("a terminal runs in Church Hub's own folder, and a request naming another is refused", async ({
    request,
    baseURL,
  }) => {
    for (const folder of [homedir(), '/', '../..', '']) {
      const refused = await request.post('/api/mixing/terminals', {
        data: { agent: 'shell', folder },
      })
      expect(refused.status(), `folder "${folder}"`).toBe(400)
    }
    const list = await (await request.get('/api/mixing/terminals')).json()
    expect(list.data.terminals).toEqual([])

    const id = await startShell(request)
    started.push(id)
    const viewer = await attach(baseURL as string, request, id)
    await ready(viewer)
    // The last folder alone: a long path wraps.
    viewer.type(
      ON_WINDOWS
        ? '"at[$(Split-Path -Leaf (Split-Path $PWD))]"\r'
        : 'echo "at[$(basename "$(dirname "$PWD")")]"\r',
    )
    await expect.poll(() => viewer.output).toContain('at[agent-sessions]')
    viewer.socket.close()
  })

  test('a resize reaches the program', async ({ request, baseURL }) => {
    const id = await startShell(request, { cols: 80, rows: 24 })
    started.push(id)
    const viewer = await attach(baseURL as string, request, id, {
      cols: '80',
      rows: '24',
    })
    await ready(viewer)
    viewer.send({ t: 'resize', cols: 50, rows: 10 })
    await expect
      .poll(() => viewer.controls.some((c) => c.t === 'size' && c.cols === 50))
      .toBe(true)
    viewer.type(`${PRINT_SIZE}\r`)
    await expect.poll(() => viewer.output).toContain('10 50')
    viewer.socket.close()
  })

  test('a viewer that gives no size gets the default one, never the 2-column minimum', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request, { cols: 80, rows: 24 })
    started.push(id)
    const viewer = await attach(baseURL as string, request, id, {
      cols: undefined,
      rows: undefined,
    })
    await ready(viewer)
    viewer.type(`${PRINT_SIZE}\r`)
    await expect.poll(() => viewer.output).toContain('30 100')
    viewer.socket.close()
  })

  test('a second viewer sees the same output and types into the same shell', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const one = await attach(baseURL as string, request, id)
    const two = await attach(baseURL as string, request, id)
    await ready(one)
    one.type('echo seen-by-$((1+1))\r')
    await expect.poll(() => one.output).toContain('seen-by-2')
    await expect.poll(() => two.output).toContain('seen-by-2')

    two.type('echo typed-on-$((3-1))\r')
    await expect.poll(() => one.output).toContain('typed-on-2')

    expect(await viewersOf(request, id)).toBe(2)
    one.socket.close()
    two.socket.close()
  })

  test('closing a terminal ends it for everyone watching', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    const viewer = await attach(baseURL as string, request, id)
    await ready(viewer)

    const res = await request.delete(`/api/mixing/terminals/${id}`)
    expect(res.status()).toBe(204)
    await expect
      .poll(() => viewer.controls.some((c) => c.t === 'closed'))
      .toBe(true)
    await viewer.closed
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data.terminals as { id: string }[]
    expect(list.map((t) => t.id)).not.toContain(id)
    expect(
      (await request.post(`/api/mixing/terminals/${id}/ticket`)).status(),
    ).toBe(404)
  })

  test('a device that is not paired gets neither the terminals nor a socket', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)

    for (const [method, path] of [
      ['GET', '/api/mixing/terminals'],
      ['POST', `/api/mixing/terminals/${id}/ticket`],
      ['POST', '/api/mixing/terminals'],
      ['DELETE', `/api/mixing/terminals/${id}`],
    ]) {
      const res = await rawRequest(lanBaseUrl(), path as string, {
        method,
        headers: { 'content-type': 'application/json' },
        body: method === 'POST' ? '{"agent":"shell"}' : undefined,
      })
      expect(res.status, `${method} ${path}`).toBe(401)
    }

    // No ticket, a made-up one, or one used twice: refused before the upgrade.
    const ws = (query: string) =>
      rawRequest(baseURL as string, `/ws/terminal?${query}`, {
        headers: {
          connection: 'Upgrade',
          upgrade: 'websocket',
          'sec-websocket-version': '13',
          'sec-websocket-key': randomBytes(16).toString('base64'),
        },
      })
    expect((await ws('')).status).toBe(403)
    expect((await ws('ticket=made-up')).status).toBe(403)
    const once = await ticket(request, id)
    const first = new WebSocket(
      `${(baseURL as string).replace(/^http/, 'ws')}/ws/terminal?ticket=${once}`,
    )
    await new Promise<void>((resolve, reject) => {
      first.onopen = () => resolve()
      first.onerror = () => reject(new Error('A good ticket was refused'))
    })
    first.close()
    expect((await ws(`ticket=${once}`)).status).toBe(403)

    // Still running, untouched.
    const list = (await (await request.get('/api/mixing/terminals')).json())
      .data.terminals as { id: string; running: boolean }[]
    expect(list.find((t) => t.id === id)?.running).toBe(true)
  })

  test('only an administrator runs a shell: view rights, a terminals account and the agent token are refused', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const id = await startShell(request)
    started.push(id)
    const call =
      (headers: Record<string, string>) => (method: string, path: string) =>
        rawRequest(base, path, {
          method,
          headers: { 'content-type': 'application/json', ...headers },
          body: method === 'POST' ? '{"agent":"shell"}' : undefined,
        })
    const changes: [string, string][] = [
      ['POST', '/api/mixing/terminals'],
      ['POST', `/api/mixing/terminals/${id}/restart`],
      ['POST', `/api/mixing/terminals/${id}/thinking`],
      ['POST', '/api/mixing/terminals/open-path'],
      // Closing too: a member must not end an administrator's session.
      ['DELETE', `/api/mixing/terminals/${id}`],
    ]

    // View rights (a cookie-less request from this computer): nothing at all.
    const viewer = call({})
    for (const [method, path] of [
      ['GET', '/api/mixing/terminals'],
      ['POST', `/api/mixing/terminals/${id}/ticket`],
      ...changes,
    ]) {
      expect(
        (await viewer(method, path)).status,
        `view: ${method} ${path}`,
      ).toBe(403)
    }

    // An account holding both terminal permissions, not an administrator:
    // it sees the list and watches, read-only, but never starts or restarts.
    const token = await signedInUser(request, base, [
      'mixing.view',
      'mixing.terminals_watch',
      'mixing.terminals_run',
    ])
    const member = call({ Cookie: `user_auth=${token}` })
    const list = await member('GET', '/api/mixing/terminals')
    expect(list.status).toBe(200)
    expect(JSON.parse(list.body).data.canRun).toBe(false)
    const watch = await member('POST', `/api/mixing/terminals/${id}/ticket`)
    expect(watch.status).toBe(200)
    expect(JSON.parse(watch.body).data.canInput).toBe(false)
    for (const [method, path] of changes) {
      const res = await member(method, path)
      expect(res.status, `member: ${method} ${path}`).toBe(403)
    }

    // The agent token: an agent never opens another terminal or reads one.
    const rotated = await request.post('/api/mixing/agents/token')
    const agentToken = (await rotated.json()).data.token as string
    const agent = call({ Authorization: `Bearer ${agentToken}` })
    for (const [method, path] of [
      ['GET', '/api/mixing/terminals'],
      ['POST', `/api/mixing/terminals/${id}/ticket`],
      ...changes,
    ]) {
      expect(
        (await agent(method, path)).status,
        `agent: ${method} ${path}`,
      ).toBe(403)
    }

    // The administrator (this spec's request) still runs it, untouched.
    const own = (await (await request.get('/api/mixing/terminals')).json()).data
    expect(own.canRun).toBe(true)
    expect(
      own.terminals.find((t: { id: string }) => t.id === id)?.running,
    ).toBe(true)
  })

  test('a dropped file is refused before it is read: by who sends it, then by its declared size', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const id = await startShell(request)
    started.push(id)
    const path = `/api/mixing/terminals/${id}/files?name=big.wav`
    // Declares 60 MB and sends none of it: only an answer from the headers
    // alone comes back, as the server never gets a body to read. Each on a
    // socket of its own, as this one still owes the server its body.
    const upload = (headers: Record<string, string>) =>
      rawRequest(base, path, {
        method: 'POST',
        headers: {
          'content-type': 'application/octet-stream',
          'content-length': String(60 * 1024 * 1024),
          connection: 'close',
          ...headers,
        },
      })
    const token = await signedInUser(request, base, [
      'mixing.view',
      'mixing.terminals_watch',
      'mixing.terminals_run',
    ])
    expect((await upload({ Cookie: `user_auth=${token}` })).status).toBe(403)
    expect((await upload({})).status).toBe(403)
    const admin = await request.storageState()
    const cookie = admin.cookies.map((c) => `${c.name}=${c.value}`).join('; ')
    expect((await upload(cookie ? { Cookie: cookie } : {})).status).toBe(413)
  })

  test('a watch-only viewer types nothing, binary or not, and a ticket opens only its own terminal', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const a = await startShell(request)
    const b = await startShell(request)
    started.push(a, b)
    const admin = await attach(base, request, a)
    await ready(admin)
    const other = await attach(base, request, b)
    await ready(other)
    other.type('echo only-in-$((2*2))b\r')
    await expect.poll(() => other.output).toContain('only-in-4b')

    const token = await signedInUser(request, base, [
      'mixing.view',
      'mixing.terminals_watch',
    ])
    const issued = await rawRequest(base, `/api/mixing/terminals/${a}/ticket`, {
      method: 'POST',
      headers: { Cookie: `user_auth=${token}` },
    })
    expect(issued.status).toBe(200)
    const { ticket: watchTicket, canInput } = JSON.parse(issued.body).data
    expect(canInput).toBe(false)
    const watcher = await attach(base, request, a, { ticket: watchTicket })
    expect(watcher.hello).toMatchObject({ canInput: false })
    // The ticket was for A: it shows A's scrollback, never B's.
    await expect.poll(() => watcher.output).toContain('ready-42')
    expect(watcher.output).not.toContain('only-in-4b')

    // Typed as JSON: refused, and said so.
    watcher.type('echo leaked-$((3*3))j\r')
    await expect
      .poll(() => watcher.controls)
      .toContainEqual({ t: 'error', message: 'read-only' })
    // As a binary frame: dropped.
    watcher.socket.send(new TextEncoder().encode('echo leaked-$((3*3))b\r'))
    admin.type('echo after-$((5*5))\r')
    await expect.poll(() => admin.output).toContain('after-25')
    expect(admin.output).not.toContain('leaked-9')
    watcher.socket.close()
  })

  test("a shell sees the person's environment, never the server's own values and secrets", async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const viewer = await attach(baseURL as string, request, id)
    await ready(viewer)
    // The test server runs with PORT and CHURCH_HUB_TEST_LAN_PORT set.
    viewer.type(`${PRINT_ENV}\r`)
    await expect.poll(() => viewer.output).toContain('env[|||]')
    expect(viewer.output).toContain('home[set]')
  })

  test('a session runs with its own token, kept across a restart, never the shared agent token', async ({
    request,
    baseURL,
  }) => {
    const id = await startShell(request)
    started.push(id)
    const first = await attach(baseURL as string, request, id)
    await ready(first)
    first.type(`${PRINT_TOKEN}\r`)
    await expect.poll(() => first.output).toMatch(/token\[chs_[\w-]{8}\]/)
    const own = first.output.match(/token\[(chs_[\w-]{8})\]/)?.[1]
    first.socket.close()

    const rotated = await request.post('/api/mixing/agents/token')
    const shared = (await rotated.json()).data.token as string
    const restarted = await request.post(`/api/mixing/terminals/${id}/restart`)
    expect(restarted.status()).toBe(200)
    const viewer = await attach(baseURL as string, request, id)
    await ready(viewer)
    viewer.type(`${PRINT_TOKEN}\r`)
    await expect.poll(() => viewer.output).toContain(`token[${own}]`)
    expect(viewer.output).not.toContain(shared.slice(-8))
  })

  test('other devices reach the terminals until an administrator turns them off, with the same rights as here, and only its own route changes it', async ({
    request,
    baseURL,
  }) => {
    const settings = async () => {
      const list = await request.get('/api/mixing/terminals')
      return (await list.json()).data.otherDevices as boolean
    }
    const save = (value: string) => {
      const db = new DatabaseSync(TEST_DB_PATH)
      // The server writes to it too: wait for its turn.
      db.exec('PRAGMA busy_timeout = 10000')
      db.exec("DELETE FROM app_settings WHERE key = 'mixing_terminals'")
      if (value) {
        db.prepare(
          "INSERT INTO app_settings (key, value) VALUES ('mixing_terminals', ?)",
        ).run(value)
      }
      db.close()
    }
    const base = lanBaseUrl()
    // Signed in here: a password from elsewhere opens no terminal (lan-door).
    const watcher = await signedInUser(request, baseURL as string, [
      'mixing.terminals_watch',
    ])
    const nobody = await signedInUser(request, baseURL as string, [
      'mixing.view',
    ])
    const { cookies } = await request.storageState()
    const admin = cookies.find((cookie) => cookie.name === 'user_auth')
      ?.value as string
    const lan = (token: string, method: string, path: string, body?: string) =>
      rawRequest(base, path, {
        method,
        headers: {
          'content-type': 'application/json',
          Cookie: `user_auth=${token}`,
        },
        body,
      })
    const id = await startShell(request)
    started.push(id)
    try {
      // Never chosen, as after an update: on, over an encrypted connection.
      save('')
      expect(await settings()).toBe(true)
      expect((await lan(admin, 'GET', '/api/mixing/terminals')).status).toBe(
        200,
      )

      // Turned off, before that update or since: off, for an administrator elsewhere too.
      save('{"otherDevices":false}')
      expect(await settings()).toBe(false)
      for (const [method, path, body] of [
        ['GET', '/api/mixing/terminals'],
        ['POST', `/api/mixing/terminals/${id}/ticket`],
        ['POST', '/api/mixing/terminals', '{"agent":"claude-code"}'],
        ['POST', '/api/mixing/terminals', '{"agent":"shell"}'],
      ] as [string, string, string?][]) {
        const res = await lan(admin, method, path, body)
        expect(res.status, `${method} ${path}`).toBe(403)
      }

      // Allowed: a person elsewhere has what their rights give them, no more.
      save('{"otherDevices":true}')
      expect(await settings()).toBe(true)
      const seen = await lan(watcher, 'GET', '/api/mixing/terminals')
      expect(seen.status).toBe(200)
      expect(JSON.parse(seen.body).data).toMatchObject({
        canRun: false,
        canChangeSettings: false,
      })
      for (const [token, method, path, body] of [
        [watcher, 'POST', '/api/mixing/terminals', '{"agent":"shell"}'],
        [watcher, 'DELETE', `/api/mixing/terminals/${id}`],
        [nobody, 'GET', '/api/mixing/terminals'],
        [nobody, 'POST', `/api/mixing/terminals/${id}/ticket`],
      ] as [string, string, string, string?][]) {
        const res = await lan(token, method, path, body)
        expect(res.status, `${method} ${path}`).toBe(403)
      }

      // Turned off: off.
      save('{"otherDevices":false}')
      expect(await settings()).toBe(false)
      expect((await lan(watcher, 'GET', '/api/mixing/terminals')).status).toBe(
        403,
      )

      // The settings API neither turns it back on nor forgets it, not even for an administrator.
      const path = '/api/settings/app_settings'
      for (const refused of [
        await request.post(path, {
          data: { key: 'mixing_terminals', value: '{"otherDevices":true}' },
        }),
        await request.delete(`${path}/mixing_terminals`),
        await request.get(`${path}/mixing_terminals`),
      ]) {
        expect(refused.status(), refused.url()).toBe(403)
      }
      expect(await settings()).toBe(false)
    } finally {
      save('')
    }
  })

  test('another device reaches the terminals only while an administrator allows it here', async ({
    request,
  }) => {
    const { cookies } = await request.storageState()
    const session = cookies.find((cookie) => cookie.name === 'user_auth')
    const lan = (method: string, path: string, body?: string) =>
      rawRequest(lanBaseUrl(), path, {
        method,
        headers: {
          'content-type': 'application/json',
          Cookie: `user_auth=${session?.value}`,
        },
        body,
      })
    const setting = (on: boolean) =>
      request.put('/api/mixing/terminals/settings', {
        data: { otherDevices: on },
      })
    const id = await startShell(request)
    started.push(id)
    try {
      // Off, by an administrator here: the administrator's own cookie, from the LAN, gets nothing.
      expect((await setting(false)).status()).toBe(200)
      const list = (await request.get('/api/mixing/terminals')).json()
      expect((await list).data).toMatchObject({
        otherDevices: false,
        canChangeSettings: true,
      })
      for (const [method, path, body] of [
        ['GET', '/api/mixing/terminals'],
        ['POST', `/api/mixing/terminals/${id}/ticket`],
        ['POST', '/api/mixing/terminals', '{"agent":"shell"}'],
        ['POST', `/api/mixing/terminals/${id}/thinking`, '{"level":"low"}'],
        ['PUT', '/api/mixing/agents/thinking', '{"codex":"low"}'],
        ['DELETE', `/api/mixing/terminals/${id}`],
      ]) {
        const res = await lan(method as string, path as string, body)
        expect(res.status, `off: ${method} ${path}`).toBe(403)
      }
      // Nor can it turn the setting on from there.
      expect(
        (
          await lan(
            'PUT',
            '/api/mixing/terminals/settings',
            '{"otherDevices":true}',
          )
        ).status,
      ).toBe(403)

      // The settings API neither turns it on nor forgets it: not for someone
      // who may change settings, not even for an administrator.
      const path = '/api/settings/app_settings'
      const key = 'mixing_terminals'
      const row = JSON.stringify({ key, value: '{"otherDevices":true}' })
      const editor = await signedInUser(request, lanBaseUrl(), [
        'settings.view',
        'settings.edit',
      ])
      for (const token of [editor, session?.value]) {
        for (const [method, url, body] of [
          ['POST', path, row],
          ['DELETE', `${path}/${key}`],
          ['GET', `${path}/${key}`],
        ]) {
          const res = await rawRequest(lanBaseUrl(), url as string, {
            method: method as string,
            headers: {
              'content-type': 'application/json',
              Cookie: `user_auth=${token}`,
            },
            body,
          })
          expect(res.status, `settings API: ${method}`).toBe(403)
        }
      }
      const still = await request.get('/api/mixing/terminals')
      expect((await still.json()).data.otherDevices).toBe(false)

      // On, here: the administrator works from the LAN too.
      expect((await setting(true)).status()).toBe(200)
      const there = JSON.parse(
        (await lan('GET', '/api/mixing/terminals')).body,
      ).data
      expect(there).toMatchObject({ canRun: true, canChangeSettings: false })
      const spawned = await lan(
        'POST',
        '/api/mixing/terminals',
        '{"agent":"shell"}',
      )
      expect(spawned.status).toBe(201)
      const remoteId = JSON.parse(spawned.body).data.id as string
      expect(
        (await lan('DELETE', `/api/mixing/terminals/${remoteId}`)).status,
      ).toBe(204)
      const ticket = JSON.parse(
        (await lan('POST', `/api/mixing/terminals/${id}/ticket`)).body,
      ).data
      expect(ticket.canInput).toBe(true)
    } finally {
      await setting(false)
    }
  })
})
