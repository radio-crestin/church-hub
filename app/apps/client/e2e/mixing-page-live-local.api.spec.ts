import { createServer, type IncomingMessage, type Server } from 'node:http'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { freePort } from './helpers/free-port'
import { createUser, loginToken } from './helpers/mixing-user'

/**
 * A page a program on this computer serves (CH-339): page_live_start with
 * port and pid registers it once that process is seen listening on the port,
 * only for an administrator or an agent on this computer; every device then
 * opens it through Church Hub at its path, whose secret is the key. The proxy
 * drops the person's credentials and the program's cookies, sends the page
 * as a sandbox, re-checks the process on every request, and stops passing
 * requests once page_live_stop ran or the program stopped listening.
 *
 * The program is a tiny HTTP server in this Playwright worker, so its pid is
 * this process's. The default `request` fixture is the super admin.
 */

interface ServedPage {
  id: string
  path: string | null
  version: number
  live: {
    startedAt: number
    stoppedAt?: number
    server?: { port: number; pid: number }
  } | null
}

interface Echo {
  method: string
  url: string
  body: string
  headers: IncomingMessage['headers']
}

const PAGE_HTML =
  '<!doctype html><title>Meters</title><a href="api/echo">echo</a>'

/** The program: its page, and an echo of what reached it. */
function startProgram(port: number): Promise<Server> {
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
    })
    req.on('end', () => {
      if (req.url === '/') {
        res.writeHead(200, {
          'Content-Type': 'text/html',
          'Set-Cookie': 'user_auth=from-the-program; Path=/',
        })
        res.end(PAGE_HTML)
        return
      }
      const echo: Echo = {
        method: req.method ?? '',
        url: req.url ?? '',
        body,
        headers: req.headers,
      }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(echo))
    })
  })
  return new Promise((resolve) =>
    server.listen(port, '127.0.0.1', () => resolve(server)),
  )
}

function context(headers: Record<string, string> = {}) {
  // A new context inherits the config's storageState: the super admin's cookie.
  return playwrightRequest.newContext({
    baseURL: test.info().project.use.baseURL,
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: headers,
  })
}

/** A caller with this computer's agent token. */
async function asAgent(request: APIRequestContext) {
  const res = await request.get('/api/mixing/agents/connection')
  expect(res.status()).toBe(200)
  const { token } = (await res.json()).data as { token: string }
  return context({
    Authorization: `Bearer ${token}`,
    'X-Church-Hub-Agent': 'claude-code',
  })
}

async function call(request: APIRequestContext, name: string, data: object) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  return { status: res.status(), body: await res.json() }
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<T> {
  const { status, body } = await call(request, name, data)
  expect(status, `${name}: ${JSON.stringify(body)}`).toBe(200)
  return body.data as T
}

test.describe('Mixing: a page a program on this computer serves', () => {
  test.describe.configure({ mode: 'serial' })

  test('only an admin or a local agent registers it, once the pid listens on the port', async ({
    request,
  }) => {
    const port = await freePort()
    const program = await startProgram(port)
    const agent = await asAgent(request)
    const userId = await createUser(request, ['mixing.view', 'mixing.control'])
    const token = await loginToken(
      test.info().project.use.baseURL as string,
      userId,
    )
    const person = await context({ 'X-User-Auth': token })
    try {
      const start = { title: 'Local meters', port, pid: process.pid }

      // A person on a phone, even with control rights, can't open a program on this computer.
      const refused = await call(person, 'page_live_start', start)
      expect(refused.status, JSON.stringify(refused.body)).toBe(403)

      // The pid must be the process listening there: not another one…
      const otherPid = await call(agent, 'page_live_start', {
        ...start,
        pid: 1,
      })
      expect(otherPid.status).toBe(400)
      expect(otherPid.body.error).toMatch(/not listening/)
      // …and a port nothing listens on is refused too.
      const nobody = await call(agent, 'page_live_start', {
        ...start,
        port: await freePort(),
      })
      expect(nobody.status).toBe(400)
      // A served page takes port and pid together, and no sources.
      const mixed = await call(agent, 'page_live_start', {
        ...start,
        sources: ['levels'],
      })
      expect(mixed.status).toBe(400)
      const half = await call(agent, 'page_live_start', { title: 'x', port })
      expect(half.status).toBe(400)

      const page = await tool<ServedPage>(agent, 'page_live_start', start)
      expect(page.path).toMatch(
        new RegExp(`^/api/mixing/pages/${page.id}/local/[0-9a-f]{48}/$`),
      )
      expect(page.live?.server).toMatchObject({ port, pid: process.pid })

      // The administrator may too: the same page again, its link kept.
      const again = await tool<ServedPage>(request, 'page_live_start', {
        ...start,
        id: page.id,
      })
      expect(again.path).toBe(page.path)
      expect(again.version).toBe(page.version + 1)
      await tool(request, 'app_page_delete', { id: page.id })
    } finally {
      await agent.dispose()
      await person.dispose()
      program.close()
    }
  })

  test('every device opens it through Church Hub, sandboxed and without its credentials, until it stops', async ({
    request,
  }) => {
    const port = await freePort()
    let program = await startProgram(port)
    const agent = await asAgent(request)
    // A phone with no session: the link's secret is the only key.
    const phone = await context()
    let id: string | null = null
    try {
      const page = await tool<ServedPage>(agent, 'page_live_start', {
        title: 'Ring-out view',
        port,
        pid: process.pid,
      })
      id = page.id
      const path = page.path as string
      // Whoever may view pages finds its link.
      const listed = await tool<ServedPage[]>(request, 'page_list', {})
      expect(listed.find((p) => p.id === id)?.path).toBe(path)

      const first = await phone.get(path)
      expect(first.status()).toBe(200)
      expect(await first.text()).toBe(PAGE_HTML)
      const headers = first.headers()
      // A document of no origin, even in a tab of its own…
      expect(headers['content-security-policy']).toContain('sandbox')
      expect(headers['referrer-policy']).toBe('no-referrer')
      // …that can't set a cookie on Church Hub's address.
      expect(headers['set-cookie']).toBeUndefined()

      // Without the slash, its relative links wouldn't resolve under the page.
      const bare = await phone.get(path.slice(0, -1), { maxRedirects: 0 })
      expect(bare.status()).toBe(308)
      expect(bare.headers().location).toBe(path)

      // Its own requests reach the program, from no origin, without the person's credentials.
      const echoed = await phone.post(`${path}api/echo?x=1`, {
        data: { gain: 3 },
        headers: {
          Origin: 'null',
          Cookie: 'user_auth=the-persons-session',
          Authorization: 'Bearer the-persons-token',
          'X-User-Auth': 'the-persons-token',
        },
      })
      expect(echoed.status()).toBe(200)
      expect(echoed.headers()['access-control-allow-origin']).toBe('*')
      const echo = (await echoed.json()) as Echo
      expect(echo).toMatchObject({
        method: 'POST',
        url: '/api/echo?x=1',
        body: JSON.stringify({ gain: 3 }),
      })
      expect(echo.headers.cookie).toBeUndefined()
      expect(echo.headers.authorization).toBeUndefined()
      expect(echo.headers['x-user-auth']).toBeUndefined()
      expect(echo.headers['x-forwarded-prefix']).toBe(path.slice(0, -1))

      // Another secret opens nothing.
      const guessed = path.replace(
        /\/local\/[0-9a-f]{48}\//,
        `/local/${'0'.repeat(48)}/`,
      )
      expect((await phone.get(guessed)).status()).toBe(404)

      // page_live_stop closes it…
      await tool(agent, 'page_live_stop', { id })
      expect((await phone.get(path)).status()).toBe(404)

      // …and a restart registers it again under the same link.
      await tool(agent, 'page_live_start', { id, port, pid: process.pid })
      expect((await phone.get(path)).status()).toBe(200)

      // The program ends: the next request finds nobody listening, and the page shows as stopped.
      program.close()
      program.closeAllConnections()
      expect((await phone.get(path)).status()).toBe(503)
      const after = await tool<ServedPage[]>(request, 'page_list', {})
      expect(after.find((p) => p.id === id)?.live?.stoppedAt).toBeTruthy()
      expect((await phone.get(path)).status()).toBe(404)

      // A new program on the same port isn't reached until it registers.
      program = await startProgram(port)
      expect((await phone.get(path)).status()).toBe(404)
    } finally {
      if (id) await tool(request, 'app_page_delete', { id })
      await agent.dispose()
      await phone.dispose()
      program.close()
      program.closeAllConnections()
    }
  })
})
