import { existsSync, mkdirSync, readdirSync } from 'node:fs'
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
      const refused = await codex.post(`/api/mixing/tools/${tool}`, {
        data: { install: true },
      })
      expect(refused.status()).toBe(400)
      expect(await refused.text()).toContain('turned off on this computer')
      const env = await call<{ next: string }>(codex, tool)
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

test('a backup from before an administrator turned them off turns nothing on again: installs, other devices, hearing, commands', async () => {
  const admin = await server.adminRequest()
  const folder = join(server.dataDir, 'backups')
  mkdirSync(folder)
  const saved = await admin.put('/api/backup/config', {
    data: { localBackupPath: folder },
  })
  expect(saved.ok(), await saved.text()).toBe(true)
  const made = await admin.post('/api/backup/local/now')
  expect(made.ok(), await made.text()).toBe(true)
  await expect
    .poll(() => readdirSync(folder).filter((name) => name.endsWith('.db')))
    .toHaveLength(1)
  const [fileName] = readdirSync(folder).filter((name) => name.endsWith('.db'))

  await call(admin, 'app_python_settings', { allowed: false })
  await call(admin, 'app_hearing_settings', { allowed: false })
  const never = await admin.put('/api/mixing/agents/permissions', {
    data: { claudeCode: 'off', codex: 'off' },
  })
  expect(never.ok()).toBe(true)
  const off = await admin.put('/api/mixing/terminals/settings', {
    data: { otherDevices: false },
  })
  expect(off.ok()).toBe(true)
  const marker = await admin.post('/api/settings/app_settings', {
    data: { key: 'e2e_after_backup', value: 'x' },
  })
  expect(marker.ok()).toBe(true)

  await call(admin, 'app_data_backup_restore', { fileName })
  // The backup's data is back: what was saved after it is gone.
  await expect
    .poll(async () =>
      (await admin.get('/api/settings/app_settings/e2e_after_backup')).text(),
    )
    .not.toContain('"x"')
  expect((await setting()).allowed).toBe(false)
  const terminals = await admin.get('/api/mixing/terminals')
  expect((await terminals.json()).data.otherDevices).toBe(false)
  const hearing = await call<{ allowed: boolean }>(
    admin,
    'app_hearing_settings',
  )
  expect(hearing.allowed).toBe(false)
  const modes = await admin.get('/api/mixing/agents/permissions')
  expect((await modes.json()).data).toMatchObject({
    claudeCode: 'off',
    codex: 'off',
  })
})
