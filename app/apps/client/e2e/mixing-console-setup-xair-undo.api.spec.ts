import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { clearStage } from './helpers/clear-stage'

/**
 * A console setup (CH-291) on an X Air (XR18 emulator), with effect types
 * that change (CH-310): Apply reads every write back as planned, effect
 * parameters included (they are on the X Air's own scale, not the X32's),
 * and Undo puts the type back before the parameters, so the whole console
 * is as it was, every effect parameter of the old effect included. Undoing
 * a change group from Mixing › Changes does the same, also when the group
 * only changed an effect's type: the settings the new effect reset (a tuned
 * decay, a delay's factor, a choice) come back with the old effect.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface SetupPlan {
  setupId: string
  plan: { fx: { slot: number; type: string; use: string }[] }
}

interface Applied {
  complete: boolean
  unverified: string[]
  failed: unknown
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

/** The emulator's whole scene, node by node: what the console holds. */
const sceneOf = (emulator: Xr18Emulator) =>
  Object.fromEntries(
    [...emulator.mixer.scene].map(([node, values]) => [node, [...values]]),
  )

test.describe('Mixing: a console setup applied and undone on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/01/config/name', 'Lead Vox')
    emulator.mixer.send('/ch/02/config/name', 'Kick')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status(), await res.text()).toBe(200)
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await clearStage(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('Apply reads back complete, and Undo restores every address, effects included', async ({
    request,
  }) => {
    const before = sceneOf(emulator)
    const setup = await tool<SetupPlan>(request, 'console_setup_plan', {})
    // The plan changes at least one effect slot's type.
    const typeChanges = setup.plan.fx.filter(
      (f) => f.use === 'send' && before[`/fx/${f.slot}`]?.[0] !== f.type,
    )
    expect(typeChanges.length).toBeGreaterThan(0)

    const applied = await tool<Applied>(request, 'console_setup_apply', {
      setupId: setup.setupId,
    })
    expect(applied.failed).toBeNull()
    expect.soft(applied.unverified).toEqual([])
    expect.soft(applied.complete).toBe(true)
    for (const f of typeChanges)
      expect(emulator.mixer.scene.get(`/fx/${f.slot}`)?.[0]).toBe(f.type)

    await tool(request, 'console_setup_undo', { setupId: setup.setupId })
    expect(sceneOf(emulator)).toEqual(before)
  })

  test("undoing a change group puts an effect's type back before its parameters", async ({
    request,
  }) => {
    const fx4 = { kind: 'fx', number: 4 }
    const apply = async (changes: object[]) => {
      const res = await request.post('/api/mixing/apply', {
        data: { changes },
      })
      expect(res.status(), await res.text()).toBe(200)
      return (await res.json()).data as { groupId: string }
    }
    // A short Hall decay, outside the Plate's 0.5-10 s: written under the Plate, it would be refused.
    expect(emulator.mixer.scene.get('/fx/4')?.[0]).toBe('HALL')
    await apply([{ target: fx4, param: 'par/02', value: 0.3 }])
    const before = sceneOf(emulator)
    const group = await apply([
      { target: fx4, param: 'type', value: 'PLAT' },
      { target: fx4, param: 'par/02', value: 3 },
    ])
    expect(emulator.mixer.scene.get('/fx/4')?.[0]).toBe('PLAT')

    const undo = await request.post(
      `/api/mixing/changes/groups/${group.groupId}/undo`,
    )
    expect(undo.status(), await undo.text()).toBe(200)
    expect(sceneOf(emulator)).toEqual(before)
  })

  test("undoing an effect's type change alone puts the old effect back as it was set, its choices included", async ({
    request,
  }) => {
    const fx3 = { kind: 'fx', number: 3 }
    const fx4 = { kind: 'fx', number: 4 }
    const apply = async (changes: object[]) => {
      const res = await request.post('/api/mixing/apply', {
        data: { changes },
      })
      expect(res.status(), await res.text()).toBe(200)
      return (await res.json()).data as { groupId: string }
    }
    await apply([{ target: fx3, param: 'type', value: 'DLY' }])
    // Tuned away from their defaults: a delay of 400 ms, its left factor 2/3 (a choice, by its index), a 0.3 s decay.
    await apply([
      { target: fx3, param: 'par/02', value: 400 },
      { target: fx3, param: 'par/04', value: 3 },
      { target: fx4, param: 'par/02', value: 0.3 },
    ])
    const before = sceneOf(emulator)
    const group = await apply([
      { target: fx3, param: 'type', value: 'HALL' },
      { target: fx4, param: 'type', value: 'PLAT' },
    ])
    expect(emulator.mixer.scene.get('/fx/3')?.[0]).toBe('HALL')
    expect(emulator.mixer.scene.get('/fx/4')?.[0]).toBe('PLAT')

    const undo = await request.post(
      `/api/mixing/changes/groups/${group.groupId}/undo`,
    )
    expect(undo.status(), await undo.text()).toBe(200)
    expect(sceneOf(emulator)).toEqual(before)

    // The settings a new effect reset are logged with its type change
    // (`resetOf`), and undoing that change alone puts them back too.
    const again = await request.post('/api/mixing/apply', {
      data: { changes: [{ target: fx3, param: 'type', value: 'HALL' }] },
    })
    expect(again.status(), await again.text()).toBe(200)
    const [type, ...resets] = (await again.json()).data.applied as {
      id: number
      change: { param: string }
      resetOf: number | null
    }[]
    expect(type?.change.param).toBe('type')
    expect(type?.resetOf).toBeNull()
    expect(resets.map((r) => r.change.param)).toContain('par/02')
    expect(resets.every((r) => r.resetOf === type?.id)).toBe(true)
    const undoType = await request.post(`/api/mixing/changes/${type?.id}/undo`)
    expect(undoType.status(), await undoType.text()).toBe(200)
    expect(sceneOf(emulator)).toEqual(before)
  })
})
