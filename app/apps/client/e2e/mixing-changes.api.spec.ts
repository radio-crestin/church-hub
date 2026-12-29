import { dirname, join } from 'node:path'
import { fileSceneStores, MockDriver } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Changes, Undo and the safety guard on the practice mixer: every write is
 * logged and can be undone, and so is a move made on the console (another app
 * writing the practice mixer's scene); nothing is held after a move by hand;
 * automation never mutes or lowers the main or the preacher's channel, nor
 * moves a level too far or too often.
 */

interface Strip {
  on: boolean
  level: number
}

interface Change {
  id: number
  groupId: string
  source: string
  reason: string | null
  change: { target: Record<string, unknown>; param: string; value: unknown }
  before: boolean | number | null
  after: boolean | number | null
  status: 'applied' | 'skipped'
  skipReason: string | null
  undoOf: number | null
  undoneBy: number | null
}

interface Tracked {
  groupId: string
  applied: Change[]
  skipped: Change[]
}

const channel = (number: number) => ({ kind: 'channel', number })
const level = (number: number, value: number) => ({
  target: channel(number),
  param: 'level',
  value,
})

async function strip(
  request: APIRequestContext,
  number: number,
): Promise<Strip> {
  const res = await request.get('/api/mixing/state')
  expect(res.status()).toBe(200)
  const { channels } = (await res.json()).data as { channels: Strip[] }
  return channels[number - 1] as Strip
}

async function mainStrip(request: APIRequestContext): Promise<Strip> {
  return (await (await request.get('/api/mixing/state')).json()).data.main
}

/** Writes as automation (or the assistant) through the test hook. */
async function automation(
  request: APIRequestContext,
  changes: unknown[],
  extra: Record<string, unknown> = {},
): Promise<Tracked> {
  const res = await request.post('/api/mixing/test/apply-tracked', {
    data: { changes, source: 'automation', reason: 'E2E song', ...extra },
  })
  expect(res.status()).toBe(200)
  return (await res.json()).data
}

async function changes(request: APIRequestContext): Promise<Change[]> {
  const res = await request.get('/api/mixing/changes?limit=50')
  expect(res.status()).toBe(200)
  return (await res.json()).data.changes
}

/** Someone moving a fader on the console: another app writing the practice mixer. */
async function moveOnConsole(address: string, value: number): Promise<void> {
  const desk = new MockDriver(
    fileSceneStores(join(dirname(TEST_DB_PATH), 'mixing', 'mock')),
  )
  await desk.connect({ ip: 'practice', port: 0 })
  await desk.setParameter(address, value)
  await desk.disconnect()
}

test.describe('Mixing: changes, undo and the operator', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')
    await request.put('/api/mixing/safety', {
      data: { preacherChannel: null },
    })
    // The console's own moves are logged only while someone watches (CH-259).
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-changes', seconds: 600 },
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/watch', {
      data: { holder: 'e2e-changes', seconds: 0 },
    })
    await request.put('/api/mixing/safety', {
      data: { preacherChannel: null },
    })
    await request.post('/api/mixing/disconnect')
  })

  test('an automation write is logged', async ({ request }) => {
    const before = await strip(request, 9)
    const target = before.level > -5 ? before.level - 3 : before.level + 3
    const result = await automation(request, [level(9, target)])
    expect(result.skipped).toEqual([])
    expect(result.applied).toHaveLength(1)

    const [latest] = await changes(request)
    expect(latest).toMatchObject({
      id: result.applied[0]?.id,
      groupId: result.groupId,
      source: 'automation',
      reason: 'E2E song',
      status: 'applied',
      undoneBy: null,
    })
    expect(latest?.before).toBeCloseTo(before.level, 0)
    expect(latest?.after).toBeCloseTo(target, 0)
    expect((await strip(request, 9)).level).toBeCloseTo(target, 0)
  })

  test('undo restores the value, alone or as a group', async ({ request }) => {
    const [logged] = await changes(request)
    const res = await request.post(`/api/mixing/changes/${logged?.id}/undo`)
    expect(res.status()).toBe(200)
    const { undone } = (await res.json()).data
    expect(undone[0]).toMatchObject({ source: 'undo', undoOf: logged?.id })
    expect((await strip(request, 9)).level).toBeCloseTo(
      logged?.before as number,
      0,
    )
    const again = await changes(request)
    expect(again.find((c) => c.id === logged?.id)?.undoneBy).toBe(undone[0].id)
    // Once undone, it isn't undone twice.
    const twice = await request.post(`/api/mixing/changes/${logged?.id}/undo`)
    expect(twice.status()).toBe(409)
    expect((await twice.json()).data.refused[0].reason).toBe('already_undone')

    // One override switch: two changes, one group, one undo.
    const was = await strip(request, 10)
    const group = await automation(request, [
      { target: channel(10), param: 'on', value: !was.on },
      level(10, was.level - 4),
    ])
    expect(group.applied).toHaveLength(2)
    const undoGroup = await request.post(
      `/api/mixing/changes/groups/${group.groupId}/undo`,
    )
    expect(undoGroup.status()).toBe(200)
    expect((await undoGroup.json()).data.undone).toHaveLength(2)
    const back = await strip(request, 10)
    expect(back.on).toBe(was.on)
    expect(back.level).toBeCloseTo(was.level, 0)
  })

  test('undo is refused when the parameter moved since, unless forced', async ({
    request,
  }) => {
    const was = await strip(request, 11)
    const auto = await automation(request, [level(11, was.level - 2)])
    // A person moves it in Church Hub afterwards.
    const moved = await request.post('/api/mixing/apply', {
      data: { changes: [level(11, was.level - 6)] },
    })
    expect(moved.status()).toBe(200)
    const id = auto.applied[0]?.id
    const refused = await request.post(`/api/mixing/changes/${id}/undo`)
    expect(refused.status()).toBe(409)
    const { refused: why } = (await refused.json()).data
    expect(why[0]).toMatchObject({ changeId: id, reason: 'changed_since' })
    expect(why[0].current).toBeCloseTo(was.level - 6, 0)
    expect((await strip(request, 11)).level).toBeCloseTo(was.level - 6, 0)

    const forced = await request.post(`/api/mixing/changes/${id}/undo`, {
      data: { force: true },
    })
    expect(forced.status()).toBe(200)
    expect((await strip(request, 11)).level).toBeCloseTo(was.level, 0)
  })

  test('a move on the console is logged, and holds nothing from automation', async ({
    request,
  }) => {
    // The practice mixer keeps its values between runs: a move that changes it.
    const desk = (await strip(request, 12)).level > -15.5 ? -16 : -15
    await moveOnConsole('/ch/12/mix/fader', desk)
    // Logged as the operator's, on the console.
    await expect
      .poll(
        async () =>
          (await changes(request)).find(
            (c) =>
              c.source === 'console' &&
              c.change.param === 'level' &&
              c.change.target.number === 12,
          )?.after,
      )
      .toBeCloseTo(desk, 0)

    const auto = await automation(request, [level(12, -12)])
    expect(auto.skipped).toEqual([])
    expect(auto.applied).toHaveLength(1)
    // A person's move in Church Hub holds nothing either.
    const moved = await request.post('/api/mixing/apply', {
      data: { changes: [level(12, -14)] },
    })
    expect(moved.status()).toBe(200)
    const again = await automation(request, [level(12, -11)])
    expect(again.skipped).toEqual([])
    expect((await strip(request, 12)).level).toBeCloseTo(-11, 0)
    expect((await request.get('/api/mixing/locks')).status()).toBe(404)
  })

  test('safety sees through raw names: mix/on, mix/fader and console addresses', async ({
    request,
  }) => {
    const main = await mainStrip(request)
    const raw = await automation(request, [
      { target: { kind: 'main' }, param: 'mix/on', value: false },
      { target: { kind: 'console' }, param: '/main/st/mix/on', value: 'OFF' },
      { target: { kind: 'main' }, param: 'mix/fader', value: main.level - 3 },
    ])
    expect(raw.applied).toEqual([])
    expect(
      raw.skipped.map((c) => [
        c.change.target.kind,
        c.change.param,
        c.skipReason,
      ]),
    ).toEqual([
      ['main', 'on', 'protected'],
      ['main', 'on', 'protected'],
      ['main', 'level', 'protected'],
    ])
    expect(await mainStrip(request)).toMatchObject({ on: main.on })

    const was = await strip(request, 17)
    const jump = was.level <= 0 ? was.level + 15 : was.level - 15
    const step = await automation(request, [
      { target: channel(17), param: 'mix/fader', value: jump },
    ])
    expect(step.skipped[0]).toMatchObject({
      skipReason: 'step_too_large',
      change: { param: 'level' },
    })
  })

  test('safety: the main and the preacher are never muted or lowered', async ({
    request,
  }) => {
    const main = await mainStrip(request)
    const lowered = await automation(request, [
      { target: { kind: 'main' }, param: 'level', value: main.level - 3 },
      { target: { kind: 'main' }, param: 'on', value: false },
    ])
    expect(lowered.applied).toEqual([])
    expect(lowered.skipped.map((c) => c.skipReason)).toEqual([
      'protected',
      'protected',
    ])
    expect(await mainStrip(request)).toMatchObject({ on: main.on })

    const set = await request.put('/api/mixing/safety', {
      data: { preacherChannel: 14 },
    })
    expect((await set.json()).data.preacherChannel).toBe(14)
    const preacher = await strip(request, 14)
    const muted = await automation(request, [
      { target: channel(14), param: 'on', value: false },
    ])
    expect(muted.skipped[0]?.skipReason).toBe('protected')
    expect((await strip(request, 14)).on).toBe(preacher.on)

    // The user's own scene mute rule is their intent: it may.
    const rule = await automation(
      request,
      [{ target: channel(14), param: 'on', value: false }],
      { userRule: true },
    )
    expect(rule.applied).toHaveLength(1)
    expect((await strip(request, 14)).on).toBe(false)
    await request.post(`/api/mixing/changes/groups/${rule.groupId}/undo`)
    expect((await strip(request, 14)).on).toBe(preacher.on)
  })

  test("a write's answer names the change it logged, whichever part of Mixing it went to: by it the page's Undo knows its own", async ({
    request,
  }) => {
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const deviceId = consoles.find((saved) => saved.active)?.id
    const was = (await strip(request, 12)).on
    const writes: [string, object][] = [
      [
        'apply',
        { changes: [{ target: channel(12), param: 'on', value: !was }] },
      ],
      ['tools/device_update', { deviceId, name: 'Named by its answer' }],
      ['tools/mixer_create', { name: 'Named by its answer' }],
    ]
    for (const [path, data] of writes) {
      const newest = async () =>
        (await (await request.get('/api/mixing/changes?limit=1')).json()).data
          .changes[0] as Change
      const before = (await newest())?.id
      const res = await request.post(`/api/mixing/${path}`, { data })
      expect(res.ok(), `${path}: ${await res.text()}`).toBe(true)
      const logged = await newest()
      const named = res.headers()['x-church-hub-change-groups']
      // One that changed nothing logs nothing, and names nothing.
      expect(named, path).toBe(
        logged.id === before ? undefined : logged.groupId,
      )
    }
    const made = (
      await (await request.get('/api/mixing/changes?limit=1')).json()
    ).data.changes[0] as Change
    expect(made.change.param).toBe('saved')

    // Undoing the last one removes a mixer: asked first, nothing written meanwhile, and `force` is no yes.
    const undo = (data: object) =>
      request.post(`/api/mixing/changes/${made.id}/undo`, { data })
    for (const data of [{}, { force: true }]) {
      const refused = await undo(data)
      expect(refused.status()).toBe(409)
      expect((await refused.json()).data).toMatchObject({
        undone: [],
        refused: [{ reason: 'removes_mixer', current: 'Named by its answer' }],
      })
    }
    const agreed = await undo({ confirmRemoval: true })
    expect(agreed.status(), await agreed.text()).toBe(200)
  })

  test('safety: a too-large step and too many writes are refused', async ({
    request,
  }) => {
    const { limits } = (await (await request.get('/api/mixing/safety')).json())
      .data
    expect(limits.maxLevelStepDb).toBe(10)
    const was = await strip(request, 15)
    const jump = was.level <= 0 ? was.level + 15 : was.level - 15
    const step = await automation(request, [level(15, jump)])
    expect(step.skipped[0]?.skipReason).toBe('step_too_large')
    expect((await strip(request, 15)).level).toBeCloseTo(was.level, 0)

    // Fading a send fully out is a switch, not a step.
    const send = { kind: 'send', channel: 15, bus: 5 }
    const fade = await automation(request, [
      { target: send, param: 'level', value: -90 },
    ])
    expect(fade.applied).toHaveLength(1)
    await request.post(`/api/mixing/changes/groups/${fade.groupId}/undo`)

    // A parameter written over and over is a loop, not a service.
    // Away from the nearer end, as the jump above, so a fader an earlier run left high never steps past +10 dB.
    const base = (await strip(request, 16)).level
    const direction = base <= 0 ? 1 : -1
    const results: Tracked[] = []
    for (let i = 1; i <= limits.maxWritesPerParameter + 2; i++) {
      results.push(await automation(request, [level(16, base + direction * i)]))
    }
    const applied = results.filter((r) => r.applied.length > 0).length
    expect(applied).toBeLessThanOrEqual(limits.maxWritesPerParameter)
    expect(results.at(-1)?.skipped[0]?.skipReason).toBe('rate_limited')

    // The assistant: one change set at a time (each a real change, or nothing is logged).
    // An agent's set from a spec before (the MCP's) may still hold the window: wait it out.
    const { changes: ai } = (
      await (await request.get('/api/mixing/changes?source=ai&limit=50')).json()
    ).data as { changes: { status: string; at: number }[] }
    const lastAi = ai.find((change) => change.status === 'applied')?.at ?? 0
    const settle = lastAi + limits.minAiSetIntervalMs - Date.now()
    // The server lets an agent apply one set per this interval.
    if (settle > 0) await new Promise((resolve) => setTimeout(resolve, settle))
    // A person's move just before holds nothing from the agent.
    const { on } = await strip(request, 3)
    await request.post('/api/mixing/apply', {
      data: { changes: [{ target: channel(3), param: 'on', value: !on }] },
    })
    const hat = await strip(request, 3)
    const first = await automation(
      request,
      [{ target: channel(3), param: 'on', value: !hat.on }],
      { source: 'ai' },
    )
    expect(first.applied).toHaveLength(1)
    const tooSoon = await automation(
      request,
      [{ target: channel(3), param: 'on', value: hat.on }],
      { source: 'ai' },
    )
    expect(tooSoon.skipped[0]?.skipReason).toBe('rate_limited')
    await request.post(`/api/mixing/changes/groups/${first.groupId}/undo`)
    expect((await strip(request, 3)).on).toBe(hat.on)
  })

  test('undoing needs mixing.control', async ({ request, baseURL }) => {
    const created = await request.post('/api/users', {
      data: {
        name: `E2E mixing viewer ${Date.now()}`,
        permissions: ['mixing.view'],
      },
    })
    expect(created.ok()).toBe(true)
    const { user, token } = (await created.json()).data
    try {
      const [latest] = await changes(request)
      const call = (method: string, path: string, body?: unknown) =>
        rawRequest(baseURL as string, path, {
          method,
          headers: {
            'X-User-Auth': token,
            'Content-Type': 'application/json',
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
      expect((await call('GET', '/api/mixing/changes')).status).toBe(200)
      expect(
        (await call('POST', `/api/mixing/changes/${latest?.id}/undo`)).status,
      ).toBe(403)
      expect(
        (
          await call(
            'POST',
            `/api/mixing/changes/groups/${latest?.groupId}/undo`,
          )
        ).status,
      ).toBe(403)
    } finally {
      await request.delete(`/api/users/${user.id}`)
    }
  })
})

/** A write that leaves the value as it was changes nothing, so the log keeps nothing of it (CH-280, a fix to CH-270's log). */
test.describe('Mixing: the log keeps only real changes', () => {
  test.describe.configure({ mode: 'serial' })

  const operator = (data: Record<string, unknown>) => ({ data })
  async function newestId(request: APIRequestContext): Promise<number> {
    const res = await request.get('/api/mixing/changes?limit=1')
    return (await res.json()).data.changes[0]?.id ?? 0
  }
  async function drag(
    request: APIRequestContext,
    number: number,
    values: number[],
  ): Promise<void> {
    const id = `drag-${number}-${Date.now()}`
    for (const [i, value] of values.entries()) {
      const res = await request.post(
        '/api/mixing/apply',
        operator({
          changes: [level(number, value)],
          gesture: { id, end: i === values.length - 1 },
        }),
      )
      expect(res.status()).toBe(200)
    }
  }

  test.beforeAll(async ({ request }) => {
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
    expect((await res.json()).data.state).toBe('connected')
    await request.put('/api/mixing/safety', {
      data: { preacherChannel: null },
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('a write to the value already there reaches the console and logs nothing', async ({
    request,
  }) => {
    await request.post(
      '/api/mixing/apply',
      operator({ changes: [level(5, -11)] }),
    )
    const newest = await newestId(request)
    const res = await request.post(
      '/api/mixing/apply',
      operator({ changes: [level(5, -11)] }),
    )
    expect(res.status()).toBe(200)
    expect((await res.json()).data).toMatchObject({ applied: [], skipped: [] })
    expect(await newestId(request)).toBe(newest)
    expect((await strip(request, 5)).level).toBeCloseTo(-11, 0)
  })

  test('a group keeps only its real changes, and one with none logs nothing', async ({
    request,
  }) => {
    // Strips no other test here writes.
    // Strip 3 asked for the value it has, strip 4 for a new one.
    const kept = (await strip(request, 3)).level
    const was = (await strip(request, 4)).level
    const moved = Math.round(was) > -50 ? Math.round(was) - 2 : -40
    const result = await automation(request, [level(3, kept), level(4, moved)])
    expect(result.applied, JSON.stringify(result)).toHaveLength(1)
    expect(result.applied[0]?.change.target).toEqual(channel(4))
    const group = (await changes(request)).filter(
      (c) => c.groupId === result.groupId,
    )
    expect(group.map((c) => c.id)).toEqual([result.applied[0]?.id])

    const newest = await newestId(request)
    const none = await automation(request, [level(3, kept), level(4, moved)])
    expect(none).toMatchObject({ applied: [], skipped: [] })
    expect(await newestId(request)).toBe(newest)
  })

  test('a drag that ends where it began logs nothing; one that comes back and goes on logs its whole move', async ({
    request,
  }) => {
    await request.post(
      '/api/mixing/apply',
      operator({ changes: [level(7, -10)] }),
    )
    const newest = await newestId(request)
    await drag(request, 7, [-8, -6, -10])
    expect(await newestId(request)).toBe(newest)
    expect((await strip(request, 7)).level).toBeCloseTo(-10, 0)

    await drag(request, 7, [-8, -10, -4])
    const [latest] = await changes(request)
    expect(latest?.id).toBeGreaterThan(newest)
    expect(latest?.change.target).toEqual(channel(7))
    expect(latest?.before).toBeCloseTo(-10, 0)
    expect(latest?.after).toBeCloseTo(-4, 0)
    const rows = (await changes(request)).filter((c) => c.id > newest)
    expect(rows).toHaveLength(1)
  })
})
