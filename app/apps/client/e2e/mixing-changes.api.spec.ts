import { dirname, join } from 'node:path'
import { fileSceneStores, MockDriver } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Changes, Undo and the safety guard on the practice mixer: every write is
 * logged and can be undone; a move made on the console (another app writing
 * the practice mixer's scene) locks that parameter from automation until it
 * is resumed; automation never mutes or lowers the main or the preacher's
 * channel, nor moves a level too far or too often.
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

async function lockKeys(request: APIRequestContext): Promise<string[]> {
  const res = await request.get('/api/mixing/locks')
  expect(res.status()).toBe(200)
  return ((await res.json()).data as { key: string }[]).map((l) => l.key)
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
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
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
    // The person's own change held the parameter: give it back.
    expect(await lockKeys(request)).toContain('channel:11:level')
    await request.post('/api/mixing/locks/resume', {
      data: { keys: ['channel:11:level'] },
    })
  })

  test('a move on the console locks the parameter, and automation skips it', async ({
    request,
  }) => {
    // The practice mixer keeps its values between runs: a move that changes it.
    const desk = (await strip(request, 12)).level > -15.5 ? -16 : -15
    await moveOnConsole('/ch/12/mix/fader', desk)
    await expect
      .poll(() => lockKeys(request), { timeout: 5000 })
      .toContain('channel:12:level')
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
        { timeout: 5000 },
      )
      .toBeCloseTo(desk, 0)

    const skipped = await automation(request, [level(12, -12)])
    expect(skipped.applied).toEqual([])
    expect(skipped.skipped[0]).toMatchObject({
      status: 'skipped',
      skipReason: 'locked',
    })
    expect((await strip(request, 12)).level).toBeCloseTo(desk, 0)
    // Only that parameter: its mute switch still follows automation.
    const was = await strip(request, 12)
    const mute = await automation(request, [
      { target: channel(12), param: 'on', value: !was.on },
    ])
    expect(mute.applied).toHaveLength(1)
    await automation(request, [
      { target: channel(12), param: 'on', value: was.on },
    ])
  })

  test('resume gives the parameter back to automation', async ({ request }) => {
    const res = await request.post('/api/mixing/locks/resume', {
      data: { keys: ['channel:12:level'] },
    })
    expect((await res.json()).data.resumed).toEqual(['channel:12:level'])
    expect(await lockKeys(request)).not.toContain('channel:12:level')
    const applied = await automation(request, [level(12, -12)])
    expect(applied.applied).toHaveLength(1)
    expect((await strip(request, 12)).level).toBeCloseTo(-12, 0)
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

    // The operator's lock holds the parameter by any of its names.
    // Somewhere the fader isn't (the practice mixer keeps its scene between runs).
    const moved =
      Math.abs((await strip(request, 18)).level + 25) < 1 ? -30 : -25
    await moveOnConsole('/ch/18/mix/fader', moved)
    await expect
      .poll(() => lockKeys(request), { timeout: 5000 })
      .toContain('channel:18:level')
    const held = await automation(request, [
      { target: { kind: 'console' }, param: '/ch/18/mix/fader', value: -24 },
    ])
    expect(held.skipped[0]?.skipReason).toBe('locked')
    expect((await strip(request, 18)).level).toBeCloseTo(moved, 0)
    await request.post('/api/mixing/locks/resume', {
      data: { keys: ['channel:18:level'] },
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
    await request.post('/api/mixing/locks/resume', {
      data: { keys: ['channel:3:on'] },
    })
    expect((await strip(request, 3)).on).toBe(hat.on)
  })

  test('undoing and resuming need mixing.control', async ({
    request,
    baseURL,
  }) => {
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
      expect((await call('GET', '/api/mixing/locks')).status).toBe(200)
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
      expect(
        (await call('POST', '/api/mixing/locks/resume', { all: true })).status,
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
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
    await request.put('/api/mixing/safety', {
      data: { preacherChannel: null },
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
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
    // Strips no other test here writes, free of the operator's locks.
    await request.post('/api/mixing/locks/resume', { data: { all: true } })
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
