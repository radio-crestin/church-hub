import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Ring-out on the practice mixer (CH-298): Lead Vox (ch 13) into its wedge
 * (bus 1). Raising the wedge's fader rings 2500 Hz first, at +1 to +2 dB;
 * the run pulls back, notches it on the wedge's EQ and climbs on, and leaves
 * the fader a margin under the most it held. One undo takes it all back, the
 * fader first. Refused without the user's go-ahead and while another runs;
 * ringout_stop puts the fader back at once.
 */

test.describe.configure({ mode: 'serial' })
test.setTimeout(120_000)

async function call(
  request: APIRequestContext,
  name: string,
  data: object = {},
) {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  return { status: res.status(), body: await res.json() }
}

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const { status, body } = await call(request, name, data)
  expect(status, `${name}: ${JSON.stringify(body)}`).toBe(200)
  return body.data as T
}

async function read(request: APIRequestContext, addresses: string[]) {
  const values = await tool<{ value: unknown }[]>(
    request,
    'osc_get_parameter',
    { address: addresses },
  )
  return values.map((v) => v.value)
}

interface Notch {
  hz: number
  gainDb: number
  q: number
  band: number
}

interface RingOut {
  ringOutId: string
  state: string
  summary: string
  mixer: { kind: string; id: string; name: string | null } | null
  stoppedBecause: string
  startDb: number
  firstRingDb: number | null
  stableDb: number
  finalDb: number
  gainedDb: number | null
  notches: Notch[]
  events: { kind: string; hz?: number }[]
}

const octaves = (a: number, b: number) => Math.abs(Math.log2(a / b))
const FADER = '/bus/01/mix/fader'

test.describe('Mixing: ring-out', () => {
  let eqBefore: unknown[]
  const eqAddresses = [
    '/bus/01/eq/on',
    ...[1, 2, 3, 4, 5, 6].flatMap((b) =>
      ['type', 'f', 'g', 'q'].map((p) => `/bus/01/eq/${b}/${p}`),
    ),
  ]

  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    eqBefore = await read(request, eqAddresses)
  })

  test.afterAll(async ({ request }) => {
    await call(request, 'ringout_stop')
    await request.post('/api/mixing/disconnect')
  })

  test('refused without the go-ahead, or into an input', async ({
    request,
  }) => {
    const unasked = await call(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
    })
    expect(unasked.status).toBe(400)
    expect(JSON.stringify(unasked.body)).toContain('userAgreed')
    const tooHigh = await call(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
      maxDb: 9,
      userAgreed: true,
    })
    expect(tooHigh.status).toBe(400)
    expect(await read(request, [FADER])).toEqual([0])
    expect((await tool(request, 'ringout_status')).running).toBe(false)
  })

  test('rings out Lead Vox into its wedge: 2500 Hz first, notched, one undo puts it back', async ({
    request,
  }) => {
    const run = await tool<RingOut>(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
      raise: 'output',
      maxDb: 6,
      // The practice singer peaks near -8 dBFS on Lead Vox (a real ring-out has nobody singing): room above it.
      maxLevelDbfs: -3,
      userAgreed: true,
    })
    expect(run.state).toBe('done')
    // The practice band keeps singing into Lead Vox (a real ring-out has the room quiet), so how far the climb gets
    // varies: what must hold is below, whatever the singer does.
    expect(['reached-max', 'max-notches', 'safety']).toContain(
      run.stoppedBecause,
    )
    expect(run.startDb).toBe(0)
    expect(run.firstRingDb).not.toBeNull()
    expect(run.firstRingDb!).toBeGreaterThan(0)
    expect(run.firstRingDb!).toBeLessThanOrEqual(3)
    const firstRing = run.events.find((e) => e.kind === 'ring')
    expect(octaves(firstRing!.hz!, 2500)).toBeLessThan(1 / 6)
    expect(run.notches.some((n) => octaves(n.hz, 2500) < 1 / 6)).toBe(true)
    expect(run.notches.every((n) => n.gainDb < 0 && n.q === 8)).toBe(true)
    expect(run.gainedDb).not.toBeNull()
    expect(run.finalDb).toBeLessThanOrEqual(6)
    expect(run.finalDb).toBeCloseTo(
      run.stoppedBecause === 'safety' ? 0 : Math.max(0, run.stableDb - 3),
      1,
    )

    // On the console: the fader where the run left it, each notch in its band, the EQ on.
    const [fader] = await read(request, [FADER])
    expect(fader as number).toBeCloseTo(run.finalDb, 1)
    for (const n of run.notches) {
      const [type, f, g, q] = await read(
        request,
        ['type', 'f', 'g', 'q'].map((p) => `/bus/01/eq/${n.band}/${p}`),
      )
      expect(type).toBe('PEQ')
      expect(octaves(f as number, n.hz)).toBeLessThan(0.05)
      expect(g as number).toBeCloseTo(n.gainDb, 0)
      expect(q as number).toBeCloseTo(8, 0)
    }
    expect(await read(request, ['/bus/01/eq/on'])).toEqual([true])

    // Kept: listed, and in the room's and Lead Vox's notes.
    const list = await tool<RingOut[]>(request, 'ringout_list')
    expect(list[0]?.ringOutId).toBe(run.ringOutId)
    expect(list[0]?.state).toBe('done')
    // Tagged with the console it ran on, as changes name their mixer.
    expect(list[0]?.mixer?.kind).toBe('console')
    expect(list[0]?.mixer?.name).toBeTruthy()
    const memory = await tool(request, 'room_memory_get')
    expect(JSON.stringify(memory)).toContain('Ring-out of Ch 13 into Bus 1')

    // One undo: the fader back at 0 and the EQ as it was.
    const undone = await tool<{ restored: number; refused: unknown[] }>(
      request,
      'ringout_undo',
      { ringOutId: run.ringOutId },
    )
    expect(undone.restored).toBeGreaterThan(0)
    expect(undone.refused).toEqual([])
    expect(await read(request, [FADER])).toEqual([0])
    expect(await read(request, eqAddresses)).toEqual(eqBefore)
    const after = await tool<RingOut[]>(request, 'ringout_list')
    expect(after[0]?.state).toBe('undone')
  })

  test('one at a time; stop puts the fader back at once', async ({
    request,
  }) => {
    const started = await tool<RingOut>(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
      raise: 'output',
      maxDb: 6,
      stepDb: 0.5,
      // Above the practice singer, whose loudest note (-5.8 dBFS) passes the default -6 and would end the run early.
      maxLevelDbfs: -3,
      userAgreed: true,
      wait: false,
    })
    expect(started.state).toBe('running')
    const status = await tool<{ running: boolean; ringOutId: string }>(
      request,
      'ringout_status',
    )
    expect(status.running).toBe(true)
    expect(status.ringOutId).toBe(started.ringOutId)

    const second = await call(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
      userAgreed: true,
    })
    expect(second.status).toBe(409)
    expect(second.body.data?.text?.key).toBe('ringout.running')
    const undoRunning = await call(request, 'ringout_undo', {
      ringOutId: started.ringOutId,
    })
    expect(undoRunning.status).toBe(409)

    await expect
      .poll(async () => (await read(request, [FADER]))[0])
      .toBeGreaterThan(0)
    const stopped = await tool<RingOut>(request, 'ringout_stop')
    expect(stopped.stoppedBecause).toBe('stopped')
    expect(stopped.finalDb).toBe(0)
    expect(await read(request, [FADER])).toEqual([0])
    expect((await tool(request, 'ringout_status')).running).toBe(false)
    await tool(request, 'ringout_undo', { ringOutId: started.ringOutId })
  })

  test('a ring so loud it trips the safety stop still counts as the first ring', async ({
    request,
  }) => {
    // The singer turned far down, 630 and 2500 Hz turned up as much: one 3 dB step makes both run away, and trips the
    // safety stop before the climb hears a ring by itself: the louder one gets its notch, the other ends the run.
    const channel = { kind: 'channel', number: 13 }
    const boost = (band: number, hz: number) =>
      Object.entries({ type: 'PEQ', f: hz, q: 4, g: 10.5 }).map(
        ([param, value]) => ({
          target: channel,
          param: `eq/${band}/${param}`,
          value,
        }),
      )
    const applied = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: channel, param: 'preamp/trim', value: -18 },
          {
            target: { kind: 'send', channel: 13, bus: 1 },
            param: 'level',
            value: 8,
          },
          ...boost(2, 630),
          ...boost(3, 2500),
          { target: channel, param: 'eq/on', value: true },
        ],
      },
    })
    expect(applied.ok(), await applied.text()).toBe(true)

    const run = await tool<RingOut>(request, 'ringout_run', {
      micChannel: 13,
      into: 1,
      raise: 'output',
      maxDb: 6,
      stepDb: 3,
      maxLevelDbfs: -23,
      userAgreed: true,
    })
    expect(run.stoppedBecause).toBe('safety')
    expect(run.notches).not.toHaveLength(0)
    expect(run.firstRingDb).toBe(3)
    expect(run.summary).toContain('first ring at 3 dB')
    // Whatever it heard, the fader is back where it started.
    expect(await read(request, [FADER])).toEqual([0])
    await tool(request, 'ringout_undo', { ringOutId: run.ringOutId })
  })
})
