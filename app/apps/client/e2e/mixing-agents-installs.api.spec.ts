import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
  test,
} from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'

/**
 * Agents may install Python and Rust unless a person turned it off (CH-413):
 * on a new install and on one that never touched the setting, off where it
 * was turned off. The app starting downloads nothing, whatever is saved: the
 * install begins when an agent asks. uv is a program that isn't there
 * (CHURCH_HUB_UV), so an install that begins fails instead of downloading.
 */

test.describe.configure({ mode: 'serial', timeout: 300_000 })

const server = new ExtraServer()
const start = () =>
  server.start({ CHURCH_HUB_UV: join(server.dataDir, 'no-uv') })

/** An install that ever began leaves its log. */
const installBegan = () =>
  existsSync(join(server.dataDir, 'mixing', 'python', 'install.log')) ||
  existsSync(join(server.dataDir, 'mixing', 'rust', 'install.log'))

/** The setting as v0.1.119 left it: `allowed` with its "Install Python by itself". */
async function restartWith(saved: object) {
  await server.stop()
  const db = new DatabaseSync(server.databasePath)
  try {
    db.prepare(
      `INSERT INTO app_settings (key, value) VALUES ('mixing_analysis', ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    ).run(JSON.stringify(saved))
  } finally {
    db.close()
  }
  await start()
}

async function call<T>(
  api: APIRequestContext,
  tool: string,
  input: object = {},
): Promise<T> {
  const res = await api.post(`/api/mixing/tools/${tool}`, { data: input })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as T
}

const setting = async () =>
  call<{ allowed: boolean }>(await server.adminRequest(), 'app_python_settings')

/** An agent on this computer, with the shared agent token. */
async function agent(): Promise<APIRequestContext> {
  const admin = await server.adminRequest()
  const { token } = (
    await (await admin.get('/api/mixing/agents/connection')).json()
  ).data as { token: string }
  return playwrightRequest.newContext({
    baseURL: server.baseURL,
    extraHTTPHeaders: {
      Authorization: `Bearer ${token}`,
      'X-Church-Hub-Agent': 'codex',
    },
  })
}

test.afterAll(() => server.dispose())

test('turned off before: it stays off, and an agent installs nothing', async () => {
  await start()
  await restartWith({ allowed: false, autoInstall: true })
  expect((await setting()).allowed).toBe(false)
  const codex = await agent()
  try {
    for (const tool of ['python_env', 'rust_env']) {
      const env = await call<{ status: string; next: string }>(codex, tool, {
        install: true,
      })
      expect(env.status).toBe('missing')
      expect(env.next).toContain('turned off on this computer')
    }
    const on = await codex.post('/api/mixing/tools/app_python_settings', {
      data: { allowed: true },
    })
    expect(on.status()).toBe(403)
  } finally {
    await codex.dispose()
  }
  expect(installBegan()).toBe(false)
})

test('allowed in v0.1.119 with "Install Python by itself": starting downloads nothing', async () => {
  await restartWith({ allowed: true, autoInstall: true })
  expect((await setting()).allowed).toBe(true)
  expect(installBegan()).toBe(false)
})

test('never touched: it is on, starting downloads nothing, and an agent installs Python without asking', async () => {
  await server.dispose()
  await start()
  expect((await setting()).allowed).toBe(true)
  expect(installBegan()).toBe(false)

  const codex = await agent()
  try {
    const missing = await call<{ status: string }>(codex, 'python_env')
    expect(missing.status).toBe('missing')
    expect(installBegan()).toBe(false)

    await call(codex, 'python_env', { install: true })
    await expect
      .poll(
        async () =>
          (await call<{ status: string }>(codex, 'python_env')).status,
      )
      .toBe('failed')
    expect(installBegan()).toBe(true)
  } finally {
    await codex.dispose()
  }
})
