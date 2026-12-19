import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Who may change what on an X Air (CH-323 on main's `mixing.setup`): a
 * person who mixes (`mixing.control`) presses a mute group, changes an
 * effect and saves a console snapshot, but the console's routing, its
 * preferences (`/config/*`, `/-prefs/*`) and loading a snapshot, which
 * rewrites them, need `mixing.setup`, whichever way the write comes: the
 * app's Apply, a tool (`osc_set_parameter`, over REST as over MCP), an undo
 * or a restore with its setup.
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

  test('a person who mixes changes the sound and mute groups, not the console setup, whichever way they write', async ({
    request,
    baseURL,
  }) => {
    let sceneId: number | undefined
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
      const desk = { kind: 'console' }

      for (const [param, value, target] of [
        ['/config/mute/1', true, desk],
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
        const res = await apply(param, value, desk)
        expect(res.status, `${param}: ${res.body}`).toBe(403)
      }

      // The agents' tools, the same function MCP calls: the sound is theirs, the setup isn't.
      const tool = (name: string, input: object) =>
        call(`/api/mixing/tools/${name}`, input)
      const fader = await tool('osc_set_parameter', {
        address: '/ch/01/mix/fader',
        value: 0.5,
      })
      expect(fader.status, fader.body).toBe(200)
      for (const params of [
        [{ address: '/routing/aux/01/src', value: 3 }],
        [{ address: '/-prefs/ponmute', value: 1 }],
        [
          { address: '/ch/01/mix/fader', value: 0.6 },
          { address: '/routing/aux/01/src', value: 3 },
        ],
      ]) {
        const res = await tool('osc_set_parameter', { params })
        expect(res.status, `${JSON.stringify(params)}: ${res.body}`).toBe(403)
      }
      const live = await tool('osc_set_live', {
        address: '/routing/aux/01/src',
        value: 3,
      })
      expect(live.status, live.body).toBe(403)
      expect(
        (await emulator.mixer.request('/routing/aux/01/src')).args[0],
      ).not.toBe(3)

      // Undoing a setup change writes the setup back: it needs what writing it needs.
      const routed = await request.post('/api/mixing/apply', {
        data: {
          changes: [{ target: desk, param: '/routing/aux/01/src', value: 4 }],
        },
      })
      expect(routed.status(), await routed.text()).toBe(200)
      const { groupId } = (await routed.json()).data as { groupId: string }
      const undoTool = await tool('osc_undo_change', { groupId })
      expect(undoTool.status, undoTool.body).toBe(403)
      const undoRest = await call(
        `/api/mixing/changes/groups/${groupId}/undo`,
        {},
      )
      expect(undoRest.status, undoRest.body).toBe(403)
      expect(
        (await emulator.mixer.request('/routing/aux/01/src')).args[0],
      ).toBe(4)

      // A restore with its setup rewrites routing; without it, or as a dry run, it only says or writes the sound.
      const taken = await request.post('/api/mixing/scenes', {
        data: { kind: 'snapshot', name: 'E2E setup access' },
      })
      expect(taken.status(), await taken.text()).toBe(201)
      sceneId = (await taken.json()).data.id as number
      const restore = (body: object) =>
        call(`/api/mixing/scenes/${sceneId}/restore`, body)
      expect((await restore({ withSetup: true })).status).toBe(403)
      const restoreTool = await tool('osc_restore_snapshot', {
        id: sceneId,
        withSetup: true,
      })
      expect(restoreTool.status, restoreTool.body).toBe(403)
      for (const body of [{}, { withSetup: true, dryRun: true }]) {
        const res = await restore(body)
        expect(res.status, `${JSON.stringify(body)}: ${res.body}`).toBe(200)
      }
      const moment = await call('/api/mixing/changes/moment', {
        at: Date.now() - 60_000,
        withSetup: true,
      })
      expect(moment.status, moment.body).toBe(403)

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
      if (sceneId) await request.delete(`/api/mixing/scenes/${sceneId}`)
      await request.delete(`/api/mixing/console-snapshots/9`, {
        data: { confirmed: true },
      })
      await request.delete(`/api/users/${userId}`)
    }
  })
})
