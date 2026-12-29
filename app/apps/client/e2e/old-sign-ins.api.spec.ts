import { randomBytes } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  readFileSync,
  rmSync,
  truncateSync,
} from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { ExtraServer } from './helpers/extra-server'
import { freePort } from './helpers/free-port'
import { LAN_HOST } from './helpers/lan-address'
import { withDatabase } from './helpers/plain-secrets'
import { rawRequest } from './helpers/raw-request'

/**
 * The update that encrypts the church network (CH-443), on a computer other
 * devices already reached: each account gets a new sign-in, since the one it
 * had crossed the network readable. That one keeps every phone and bookmark
 * working, opens no terminal and shows no other sign-in; the church computer
 * itself goes on as before, making codes; and "Stop old codes" ends what is
 * from before, never the computer's own window.
 */

const server = new ExtraServer()
let api: APIRequestContext
let lan = ''

/** Another device's request, over https, with a sign-in. */
const elsewhere = (
  token: string,
  path: string,
  method = 'GET',
  input?: object,
) =>
  rawRequest(lan, path, {
    method,
    headers: { 'X-User-Auth': token, 'Content-Type': 'application/json' },
    body: input && JSON.stringify(input),
  })

/** The church computer's own window, with a sign-in. */
const here = (token: string, path: string) =>
  rawRequest(server.baseURL, path, {
    headers: { Cookie: `user_auth=${token}` },
  })

const tokensIn = (body: string): string[] =>
  (JSON.parse(body).data as { token: string }[]).map(({ token }) => token)

/** Every address of the API that is read, but those whose answer never ends. */
async function readAddresses(): Promise<string[]> {
  const spec = (await (await api.get('/api/openapi.json')).json()) as {
    paths: Record<string, Record<string, unknown>>
  }
  return Object.entries(spec.paths)
    .filter(([path, methods]) => methods.get && !/stream|events/.test(path))
    .map(([path]) => path.replace(/\{[^}]+\}/g, '1'))
}

/** An account's sign-in, a device's, a network code or an access link. */
const SIGN_IN = /\b(usr|pag|cod|acc)_[\w-]{16,}/

test.afterAll(async () => {
  await api?.dispose()
  await server.dispose()
})

test('after the update old sign-ins work as before but for terminals and codes, the church computer makes codes, and stopping the old ones leaves it signed in', async () => {
  const env = { CHURCH_HUB_TEST_LAN_PORT: String(await freePort()) }
  await server.start(env)
  api = await server.adminRequest()
  const { cookies } = await api.storageState()
  const old = cookies.find(({ name }) => name === 'user_auth')?.value as string

  await test.step('the update, on a computer whose terminals are off for other devices', async () => {
    const off = await api.put('/api/mixing/terminals/settings', {
      data: { otherDevices: false },
    })
    expect(off.status()).toBe(200)
    await api.dispose()
    await server.stop()
    withDatabase(server.databasePath, (db) =>
      db
        .prepare("DELETE FROM app_settings WHERE key = 'open_sign_ins_renewed'")
        .run(),
    )
    await server.start(env)
    api = await server.adminRequest()
    const door = await (
      await fetch(
        `http://127.0.0.1:${env.CHURCH_HUB_TEST_LAN_PORT}/api/direct-link`,
      )
    ).json()
    lan = `https://${LAN_HOST}:${door.data.httpsPort}`
  })

  await test.step('another device goes on with it, but opens no terminal and sees no code', async () => {
    const me = await elsewhere(old, '/api/auth/me')
    expect(JSON.parse(me.body).data.needsNewCode).toBe(true)
    expect((await elsewhere(old, '/api/songs?limit=1')).status).toBe(200)
    expect((await elsewhere(old, '/api/mixing/terminals')).status).toBe(403)
    const people = tokensIn((await elsewhere(old, '/api/users')).body)
    expect(people.filter((token) => token !== '')).toEqual([])
  })

  await test.step('nor does the log: an address with a sign-in was refused, a line is from before the update', async () => {
    const signIn = `usr_${randomBytes(24).toString('base64url')}`
    const refused = await rawRequest(
      server.baseURL,
      `/api/auth/user/${signIn}`,
      { method: 'POST', headers: { Origin: 'https://foreign.example' } },
    )
    expect(refused.status).toBe(403)
    const { data } = await (await api.get('/api/logs/path')).json()
    const today = new Date().toISOString().slice(0, 10)
    // As the desktop app names its log, the oldest day the page shows.
    const day = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10)
    const earlier = join(data.path, `tauri-${day}.log`)
    const size = existsSync(earlier) ? readFileSync(earlier).length : null
    appendFileSync(earlier, `Opened /api/auth/user/${signIn}\n`)
    try {
      const { body } = await elsewhere(old, '/api/logs/content')
      expect(body, 'both lines are there').toContain('Opened /api/auth/user/')
      expect(body).toMatch(/Refused POST \/api\/auth\/user\/usr_\*/)
      expect(body).not.toContain(signIn)
      // Cut in the middle of it.
      const cut = await elsewhere(old, '/api/logs/content?maxBytes=20')
      expect(cut.body).not.toContain(signIn.slice(-15))
    } finally {
      // As it was: it may be a developer's own.
      if (size === null) rmSync(earlier)
      else truncateSync(earlier, size)
    }
    const written = readFileSync(join(data.path, `server-${today}.log`), 'utf8')
    expect(written).not.toContain(signIn)
  })

  await test.step('nor does any other address show it a sign-in', async () => {
    const addresses = await readAddresses()
    expect(addresses.length).toBeGreaterThan(150)
    const shown = await Promise.all(
      addresses.map(async (path) => {
        const { body } = await elsewhere(old, path)
        return SIGN_IN.test(body) ? path : null
      }),
    )
    expect(shown.filter(Boolean)).toEqual([])
  })

  await test.step('nor does it run code on the church computer, or reach its files: whatever takes an administrator there', async () => {
    const tool = (name: string, input: object) =>
      elsewhere(old, `/api/mixing/tools/${name}`, 'POST', input)
    const refused = await Promise.all([
      elsewhere(old, '/api/mixing/hostfx/plugins/install?name=a.vst3', 'POST'),
      tool('host_fx_plugin_folders', { add: '/' }),
      tool('host_fx_plugins', { rescan: true }),
      tool('host_fx_settings', { pluginsAllowed: true }),
      tool('python_env', { install: true }),
      tool('python_env', { reinstall: true }),
      tool('python_install', { packages: ['iniconfig'], use: 'a test' }),
      tool('app_python_settings', { allowed: true }),
      tool('rust_env', { install: true }),
      tool('app_hearing_settings', { allowed: true }),
      tool('app_hearing_codex_sign_in', {}),
    ])
    for (const { status, body } of refused) {
      expect(status, body).toBe(403)
      expect(JSON.parse(body).data.text.key).toBe('refused.newCodeNeeded')
    }
    const { body } = await tool('app_python_settings', {})
    expect(JSON.parse(body).data.canAllow).toBe(false)
  })

  let renewed = ''
  await test.step('the church computer, signed in with it too, makes codes and gets the new sign-in', async () => {
    const people = tokensIn((await here(old, '/api/users')).body)
    expect(people.length).toBeGreaterThan(0)
    for (const token of people) expect(token).toMatch(/^usr_/)
    expect(people).not.toContain(old)

    const me = await here(old, '/api/auth/me')
    expect(JSON.parse(me.body).data.needsNewCode).toBeUndefined()
    renewed =
      [me.headers['set-cookie'] ?? []]
        .flat()
        .join()
        .match(/user_auth=([^;]+)/)?.[1] ?? ''
    expect(people).toContain(renewed)
    // Turned off before the update, and off still; on again when they say so.
    const terminals = '/api/mixing/terminals'
    expect((await elsewhere(renewed, terminals)).status).toBe(403)
    await api.put(`${terminals}/settings`, { data: { otherDevices: true } })
    expect((await elsewhere(renewed, terminals)).status).toBe(200)
    expect((await elsewhere(old, terminals)).status).toBe(403)
  })

  await test.step('the old ones stopped: other devices are out, the computer is not', async () => {
    const before = await (await api.get('/api/old-sign-ins')).json()
    expect(before.data.count).toBeGreaterThan(0)
    const after = await (await api.delete('/api/old-sign-ins')).json()
    expect(after.data.count).toBe(0)
    expect((await elsewhere(old, '/api/songs?limit=1')).status).toBe(401)
    expect((await here(renewed, '/api/users')).status).toBe(200)
  })
})
