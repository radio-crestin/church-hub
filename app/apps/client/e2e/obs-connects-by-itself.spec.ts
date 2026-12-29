import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { setAppLanguage } from './helpers/app-language'
import { freePort } from './helpers/free-port'
import { createUser, loginToken } from './helpers/mixing-user'
import { type MockObs, startMockObs } from './helpers/mock-obs-websocket'
import { OBS_FOLDER, openObs, writeObsSettings } from './helpers/obs-program'
import { rawRequest } from './helpers/raw-request'

/**
 * Connecting to an OBS on this computer needs nothing typed (CH-421): its
 * WebSocket server, off in every new OBS, is switched on in OBS's own
 * settings while OBS is closed, and its port and password are read there.
 * The page says when to close OBS and when to open it, and goes on by
 * itself. Both places OBS has kept it in: a section of global.ini, and the
 * plug-in's own config.json. The mock OBS lets nobody in without the
 * password.
 */

test.describe.configure({ mode: 'serial' })

const PASSWORD = 'made-by-obs\\1'

/** OBS 28 to 30's settings; its values escape a backslash. */
const oldObs = (port: number) =>
  [
    '\uFEFF[General]',
    'LastVersion=503316482',
    '',
    '[OBSWebSocket]',
    'FirstLoad=false',
    'ServerEnabled=false',
    `ServerPort=${port}`,
    'AlertsEnabled=false',
    'AuthRequired=true',
    `ServerPassword=${PASSWORD.replaceAll('\\', '\\\\')}`,
    '',
    '[BasicWindow]',
    'gridMode=true',
    '',
  ].join('\r\n')

const read = (path: string) => readFileSync(join(OBS_FOLDER, path), 'utf8')

const isConnected = async (request: APIRequestContext) => {
  const res = await request.get('/api/livestream/obs/status')
  return (await res.json()).data.connected as boolean
}

async function connect(request: APIRequestContext) {
  const res = await request.post('/api/livestream/obs/connect')
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data.needs as string | null
}

test.describe('Church Hub connects to the OBS on this computer by itself', () => {
  let obs: MockObs | undefined
  let closeObs: (() => Promise<void>) | undefined
  let saved: Record<string, unknown>

  test.beforeAll(async ({ request }) => {
    const res = await request.get('/api/livestream/obs/config')
    saved = (await res.json()).data
  })

  test.beforeEach(async ({ request }) => {
    await request.post('/api/livestream/obs/disconnect')
    // As every church starts: this computer, and nobody typed a password.
    await request.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: await freePort(), password: '' },
    })
  })

  test.afterEach(async () => {
    await closeObs?.()
    await obs?.close()
    closeObs = undefined
    obs = undefined
  })

  test.afterAll(async ({ request }) => {
    writeObsSettings({})
    await request.post('/api/livestream/obs/disconnect')
    await request.put('/api/livestream/obs/config', { data: saved })
  })

  test('the OBS page asks to close OBS, then to open it, and connects', async ({
    page,
    request,
  }) => {
    const port = await freePort()
    const before = oldObs(port)
    writeObsSettings({ 'global.ini': before })
    closeObs = await openObs()

    await setAppLanguage(page, 'en')
    await page.goto('/settings/livestream/obs')
    await page.getByTestId('obs-connect').click()
    await expect(page.getByTestId('obs-needs-close_obs')).toBeVisible()
    // OBS would write its own settings over it as it closes.
    expect(read('global.ini')).toBe(before)

    await closeObs()
    await expect(page.getByTestId('obs-needs-open_obs')).toBeVisible()
    expect(read('global.ini')).toBe(
      before.replace('ServerEnabled=false', 'ServerEnabled=true'),
    )

    closeObs = await openObs()
    obs = await startMockObs({ port, password: PASSWORD })
    await expect(page.getByTestId('obs-settings-connection')).toContainText(
      'OBS connected',
    )
    expect(await isConnected(request)).toBe(true)
  })

  test("a newer OBS's own file is switched on too, always with a password", async ({
    request,
  }) => {
    const port = await freePort()
    const path = 'plugin_config/obs-websocket/config.json'
    writeObsSettings({
      'global.ini': '[General]\nLastVersion=520093697\n',
      [path]: JSON.stringify({
        alerts_enabled: true,
        auth_required: false,
        first_load: false,
        server_enabled: false,
        server_password: '',
        server_port: port,
      }),
    })
    expect(await connect(request)).toBe('open_obs')
    const written = JSON.parse(read(path)) as Record<string, unknown>
    expect(written).toMatchObject({
      alerts_enabled: true,
      auth_required: true,
      server_enabled: true,
      server_port: port,
    })
    const password = String(written.server_password)
    expect(password.length).toBeGreaterThanOrEqual(16)
    expect(read('global.ini')).toBe('[General]\nLastVersion=520093697\n')

    obs = await startMockObs({ port, password })
    expect(await connect(request)).toBeNull()
    expect(await isConnected(request)).toBe(true)
  })

  test('with no OBS on this computer it says so', async ({ request }) => {
    writeObsSettings({})
    expect(await connect(request)).toBe('find_obs')
  })

  test('an address that is not valid, put right at once, leaves the connection alone', async ({
    request,
  }) => {
    const wrong = await request.put('/api/livestream/obs/config', {
      data: { host: 'not a host', port: await freePort() },
    })
    expect(wrong.status(), await wrong.text()).toBe(200)
    await request.post('/api/livestream/obs/connect')

    obs = await startMockObs({ password: PASSWORD })
    await request.put('/api/livestream/obs/config', {
      data: { host: '127.0.0.1', port: obs.port, password: PASSWORD },
    })
    await request.post('/api/livestream/obs/connect')
    await expect.poll(() => isConnected(request)).toBe(true)
    // Time is what is tested: a try to connect is given up after 10 s, and the
    // app would connect again 3 s after losing OBS.
    const end = Date.now() + 11_000
    while (Date.now() < end) {
      expect(await isConnected(request)).toBe(true)
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  })

  test("who may not change the settings leaves OBS's as they are", async ({
    baseURL,
    request,
  }) => {
    const before = oldObs(await freePort())
    writeObsSettings({ 'global.ini': before })
    const id = await createUser(request, ['livestream.use'])
    try {
      const token = await loginToken(baseURL as string, id)
      const refused = await rawRequest(
        baseURL as string,
        '/api/livestream/obs/connect',
        { method: 'POST', headers: { Cookie: `user_auth=${token}` } },
      )
      expect(refused.status, refused.body).toBe(500)
      expect(read('global.ini')).toBe(before)
    } finally {
      await request.delete(`/api/users/${id}`)
    }
  })
})
