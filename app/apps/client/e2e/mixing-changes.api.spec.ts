import { dirname, join } from 'node:path'
import { MockDriver, setWorkdir } from '@church-hub/mixer-osc'
import { type APIRequestContext, expect, test } from '@playwright/test'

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
  setWorkdir(join(dirname(TEST_DB_PATH), 'mixing'))
  const desk = new MockDriver()
  await desk.connect({ ip: 'practice', port: 0 })
  await desk.setParameter(address, value)
  await desk.disconnect()
}

test.describe('Mixing: changes, undo and the operator', () => {
  test.describe.configure({ mode: 'serial' })

  test.beforeAll(async ({ request }) => {
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'practice' },
    })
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
    await moveOnConsole('/ch/12/mix/fader', -15)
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
      .toBeCloseTo(-15, 0)

    const skipped = await automation(request, [level(12, -12)])
    expect(skipped.applied).toEqual([])
    expect(skipped.skipped[0]).toMatchObject({
      status: 'skipped',
      skipReason: 'locked',
    })
    expect((await strip(request, 12)).level).toBeCloseTo(-15, 0)
    // Only that parameter: its mute switch still follows automation.
    const was = await strip(request, 12)
    const mute = await automation(request, [
      { target: channel(12), param: 'on', value: was.on },
    ])
    expect(mute.applied).toHaveLength(1)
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
    const base = (await strip(request, 16)).level
    const results: Tracked[] = []
    for (let i = 1; i <= limits.maxWritesPerParameter + 2; i++) {
      results.push(await automation(request, [level(16, base + i)]))
    }
    const applied = results.filter((r) => r.applied.length > 0).length
    expect(applied).toBeLessThanOrEqual(limits.maxWritesPerParameter)
    expect(results.at(-1)?.skipped[0]?.skipReason).toBe('rate_limited')

    // The assistant: one change set at a time.
    const hat = await strip(request, 3)
    await automation(
      request,
      [{ target: channel(3), param: 'on', value: hat.on }],
      {
        source: 'ai',
      },
    )
    const tooSoon = await automation(
      request,
      [{ target: channel(3), param: 'on', value: hat.on }],
      { source: 'ai' },
    )
    expect(tooSoon.skipped[0]?.skipReason).toBe('rate_limited')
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
