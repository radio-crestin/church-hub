import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Who may change what on an X Air from Routing & FX (CH-323 on main's
 * `mixing.setup`): a person who mixes (`mixing.control`) presses a mute group,
 * changes an effect and saves a console snapshot, but the console's routing,
 * its preferences (`/config/*`, `/-prefs/*`) and loading a snapshot, which
 * rewrites them, need `mixing.setup`.
 */

test.describe.configure({ mode: 'serial' })

const PASSWORD = 'e2e-console-setup-123'
let emulator: Xr18Emulator

test.describe('Mixing: console setup needs mixing.setup', () => {
  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('a person who mixes changes the sound and mute groups, not the console setup', async ({
    request,
    baseURL,
  }) => {
    const created = await request.post('/api/users', {
      data: {
        name: `E2E Console mixer ${Date.now()}`,
        permissions: ['mixing.view', 'mixing.control'],
        password: PASSWORD,
      },
    })
    expect([200, 201]).toContain(created.status())
    const userId = (await created.json()).data.user.id as number
    try {
      const login = await rawRequest(baseURL as string, '/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, password: PASSWORD }),
      })
      const cookie = [login.headers['set-cookie'] ?? []].flat().join('\n')
      const token = cookie.match(/user_auth=([^;]+)/)?.[1] as string
      const call = (path: string, body: object) =>
        rawRequest(baseURL as string, path, {
          method: 'POST',
          headers: {
            Cookie: `user_auth=${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        })
      const apply = (param: string, value: unknown, target: object) =>
        call('/api/mixing/apply', { changes: [{ target, param, value }] })
      const console = { kind: 'console' }

      for (const [param, value, target] of [
        ['/config/mute/1', true, console],
        ['type', 'DLY', { kind: 'fx', number: 3 }],
      ] as const) {
        const res = await apply(param, value, target)
        expect(res.status, `${param}: ${res.body}`).toBe(200)
      }
      for (const [param, value] of [
        ['/routing/aux/01/src', 3],
        ['/config/linkcfg/eq', true],
        ['/config/solo/mono', true],
        ['/-prefs/ponmute', true],
      ] as const) {
        const res = await apply(param, value, console)
        expect(res.status, `${param}: ${res.body}`).toBe(403)
      }
      expect(
        (await emulator.mixer.request('/routing/aux/01/src')).args[0],
      ).not.toBe(3)

      const save = await call('/api/mixing/console-snapshots/9/save', {
        name: 'Mixer saved',
        confirmed: true,
      })
      expect(save.status, save.body).toBe(200)
      const load = await call('/api/mixing/console-snapshots/9/load', {
        confirmed: true,
      })
      expect(load.status, load.body).toBe(403)
    } finally {
      await request.delete(`/api/mixing/console-snapshots/9`, {
        data: { confirmed: true },
      })
      await request.delete(`/api/users/${userId}`)
    }
  })
})
