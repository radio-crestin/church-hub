import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import {
  fakeAgentCalls,
  installFakeAgent,
  removeFakeAgents,
  writeFakeAgentConfig,
} from './helpers/fake-agents'
import { lanBaseUrl } from './helpers/lan-address'
import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Codex beside Claude Code (CH-270): each agent's permission mode, an
 * administrator's choice; each agent's state (installed, connected,
 * active); and Connect, which runs the agent's own `mcp add`, for an
 * administrator at the Church Hub computer only. The agents are stand-ins
 * (helpers/fake-agents.ts): the real `claude` and `codex` never run.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface AgentStatus {
  id: string
  installed: boolean | null
  connected: boolean | null
  active: boolean
  lastChangeAt: number | null
}

const DEFAULT_MODES = { claudeCode: 'accept-edits', codex: 'ask' }

async function statuses(request: APIRequestContext) {
  const res = await request.get('/api/mixing/agents/status')
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as {
    agents: AgentStatus[]
    canConnect: boolean
  }
}

async function agent(request: APIRequestContext, id: string) {
  const found = (await statuses(request)).agents.find((a) => a.id === id)
  expect(found, id).toBeTruthy()
  return found as AgentStatus
}

/** A signed-in user with exactly these permissions: their session token. */
async function userToken(
  request: APIRequestContext,
  permissions: string[],
): Promise<{ id: number; token: string }> {
  const res = await request.post('/api/users', {
    data: {
      name: `E2E agent setup ${Date.now()}-${Math.random()}`,
      permissions,
    },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  return { id: data.user.id, token: data.token }
}

/** The super admin's own session token, from the fixture's cookie. */
async function adminToken(request: APIRequestContext): Promise<string> {
  const { cookies } = await request.storageState()
  const token = cookies.find((c) => c.name === 'user_auth')?.value
  expect(token, 'the super admin is signed in').toBeTruthy()
  return token as string
}

test.describe('Mixing: AI agents set up from Settings', () => {
  test.describe.configure({ mode: 'serial' })
  const users: number[] = []

  test.beforeAll(() => removeFakeAgents())

  test.afterAll(async ({ request }) => {
    removeFakeAgents()
    await request.put('/api/mixing/agents/permissions', { data: DEFAULT_MODES })
    for (const id of users) await request.delete(`/api/users/${id}`)
    await request.post('/api/mixing/disconnect')
  })

  test('the permission modes start safe, and only an administrator changes them', async ({
    request,
    baseURL,
  }) => {
    const base = baseURL as string
    const read = await request.get('/api/mixing/agents/permissions')
    expect((await read.json()).data).toEqual({
      ...DEFAULT_MODES,
      canChange: true,
    })

    const changed = await request.put('/api/mixing/agents/permissions', {
      data: { codex: 'full-access' },
    })
    expect(changed.status()).toBe(200)
    expect((await changed.json()).data).toMatchObject({
      claudeCode: 'accept-edits',
      codex: 'full-access',
    })
    const notAMode = await request.put('/api/mixing/agents/permissions', {
      data: { claudeCode: 'yolo' },
    })
    expect(notAMode.status()).toBe(400)

    // Mixing setup reads them, but only an administrator changes them.
    const setup = await userToken(request, ['mixing.view', 'mixing.setup'])
    users.push(setup.id)
    const asSetup = await rawRequest(base, '/api/mixing/agents/permissions', {
      headers: { 'X-User-Auth': setup.token },
    })
    expect(asSetup.status).toBe(200)
    expect(JSON.parse(asSetup.body).data.canChange).toBe(false)
    const setupPut = await rawRequest(base, '/api/mixing/agents/permissions', {
      method: 'PUT',
      headers: {
        'X-User-Auth': setup.token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ claudeCode: 'bypass' }),
    })
    expect(setupPut.status).toBe(403)

    // A viewer can't read or change them.
    const viewer = await userToken(request, ['mixing.view'])
    users.push(viewer.id)
    for (const method of ['GET', 'PUT']) {
      const res = await rawRequest(base, '/api/mixing/agents/permissions', {
        method,
        headers: {
          'X-User-Auth': viewer.token,
          'Content-Type': 'application/json',
        },
        body: method === 'PUT' ? JSON.stringify({ codex: 'ask' }) : undefined,
      })
      expect(res.status, method).toBe(403)
    }

    // Nor around the route, through the settings API.
    const sideways = await request.post('/api/settings/app_settings', {
      data: {
        key: 'mixing_agent_permissions',
        value: JSON.stringify({ claudeCode: 'bypass', codex: 'full-access' }),
      },
    })
    expect(sideways.status()).toBe(403)
    expect(
      (await (await request.get('/api/mixing/agents/permissions')).json()).data
        .claudeCode,
    ).toBe('accept-edits')
  })

  test("each agent's state: installed, connected, and active after a change", async ({
    request,
  }) => {
    const none = await statuses(request)
    expect(none.canConnect).toBe(true)
    expect(none.agents.map((a) => a.id)).toEqual([
      'claude-code',
      'codex',
      'claude-desktop',
    ])
    for (const id of ['claude-code', 'codex']) {
      expect(none.agents.find((a) => a.id === id)).toMatchObject({
        installed: false,
        connected: false,
      })
    }
    // Claude Desktop is an app: Church Hub doesn't look for it or read its config.
    expect(none.agents.find((a) => a.id === 'claude-desktop')).toMatchObject({
      installed: null,
      connected: null,
    })

    installFakeAgent('codex')
    expect(await agent(request, 'codex')).toMatchObject({
      installed: true,
      connected: false,
    })
    writeFakeAgentConfig('codex')
    expect((await agent(request, 'codex')).connected).toBe(true)

    // Codex asks for a change: it is active, even when the guard holds the
    // change back. (Lowering the main always is: no applied set, so the other
    // specs' agents keep their turn.) The test database outlives one run, so
    // only this change is checked.
    const before = Date.now()
    await connectFreshPracticeMixer(request)
    const { token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data
    const codex = await playwrightRequest.newContext({
      baseURL: test.info().project.use.baseURL,
      storageState: { cookies: [], origins: [] },
      extraHTTPHeaders: {
        Authorization: `Bearer ${token}`,
        'X-Church-Hub-Agent': 'codex',
      },
    })
    try {
      const set = await codex.post('/api/mixing/tools/osc_set_parameter', {
        data: {
          changes: [{ target: 'main', param: 'on', value: false }],
          reason: 'E2E: Codex tries to mute the room',
        },
      })
      expect(set.status(), await set.text()).toBe(200)
      expect((await set.json()).data.skipped).toHaveLength(1)
    } finally {
      await codex.dispose()
    }
    const active = await agent(request, 'codex')
    expect(active.active).toBe(true)
    expect(active.lastChangeAt).toBeGreaterThanOrEqual(before)
  })

  test("Connect runs the agent's own mcp add, and never says the token", async ({
    request,
  }) => {
    removeFakeAgents()
    installFakeAgent('claude')
    installFakeAgent('codex')
    const { token } = (
      await (await request.get('/api/mixing/agents/connection')).json()
    ).data as { token: string }

    const claude = await request.post('/api/mixing/agents/connect', {
      data: { agent: 'claude-code' },
    })
    expect(claude.status(), await claude.text()).toBe(200)
    expect((await claude.json()).data).toMatchObject({
      id: 'claude-code',
      installed: true,
      connected: true,
    })
    const claudeCalls = fakeAgentCalls('claude')
    expect(claudeCalls[0]).toBe('mcp remove --scope user church-hub')
    expect(claudeCalls[1]).toMatch(
      /^mcp add --transport http --scope user church-hub http:\/\/127\.0\.0\.1:\d+\/api\/mixing\/mcp --header Authorization: Bearer cha_/,
    )

    const codex = await request.post('/api/mixing/agents/connect', {
      data: { agent: 'codex' },
    })
    expect(codex.status(), await codex.text()).toBe(200)
    expect((await codex.json()).data.connected).toBe(true)
    const [, codexAdd] = fakeAgentCalls('codex')
    expect(codexAdd).toContain('mcp add church-hub --env CHURCH_HUB_URL=')
    expect(codexAdd).toContain(' -- ')
    expect(codexAdd).toContain('--mcp')

    // A failing agent: what it said comes back, without the token.
    installFakeAgent('codex', { fails: true })
    const failed = await request.post('/api/mixing/agents/connect', {
      data: { agent: 'codex' },
    })
    expect(failed.status()).toBe(502)
    const said = await failed.text()
    expect(said).toContain('refused: mcp add church-hub')
    expect(said).not.toContain(token)

    // Only the two command-line agents.
    const desktop = await request.post('/api/mixing/agents/connect', {
      data: { agent: 'claude-desktop' },
    })
    expect(desktop.status()).toBe(400)
  })

  test('Connect is refused to anyone but an administrator at this computer', async ({
    request,
    baseURL,
  }) => {
    const body = JSON.stringify({ agent: 'codex' })
    const json = { 'Content-Type': 'application/json' }

    // Mixing setup, but not an administrator.
    const setup = await userToken(request, ['mixing.view', 'mixing.setup'])
    users.push(setup.id)
    const notAdmin = await rawRequest(
      baseURL as string,
      '/api/mixing/agents/connect',
      {
        method: 'POST',
        headers: { ...json, 'X-User-Auth': setup.token },
        body,
      },
    )
    expect(notAdmin.status).toBe(403)
    expect(
      JSON.parse(
        (
          await rawRequest(baseURL as string, '/api/mixing/agents/status', {
            headers: { 'X-User-Auth': setup.token },
          })
        ).body,
      ).data.canConnect,
    ).toBe(false)

    // The administrator, from another device on the network.
    const remote = await rawRequest(
      lanBaseUrl(),
      '/api/mixing/agents/connect',
      {
        method: 'POST',
        headers: { ...json, 'X-User-Auth': await adminToken(request) },
        body,
      },
    )
    expect(remote.status, remote.body).toBe(403)
    expect(remote.body).toContain('Church Hub computer')

    // No session at all, from the network.
    const anonymous = await rawRequest(
      lanBaseUrl(),
      '/api/mixing/agents/connect',
      { method: 'POST', headers: json, body },
    )
    expect(anonymous.status).toBe(401)
  })
})
