import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Recording during a service is always allowed and nothing takes it apart
 * (the user's rule, 2026-12-18): on the practice mixer (an X32) a monitor
 * started beside a recording never takes the card block or the output patch
 * a track records, a monitor released mid-take hands what it would put back
 * to the recording (which puts it back when it ends), a monitor set again
 * where a recording now holds the console is refused, and the monitor's plan
 * says when a recording records it.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

test.describe.configure({ mode: 'serial' })

interface Text {
  key: string
  params?: Record<string, unknown>
}

interface Plan {
  usbChannels: number[]
  requires: Record<string, string | number>
  changes: { address: string; value: string | number }[]
  warnings: Text[]
  conflicts: Text[]
  held: boolean
}

interface Started {
  recording: { id: string; routing: { changed: { address: string }[] } }
}

const MAIN = { mix: { kind: 'main' } }
const CARD_25 = '/config/routing/CARD/25-32'

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

async function value(request: APIRequestContext, address: string) {
  const data = await tool<{ value: string | number }[]>(
    request,
    'osc_get_parameter',
    { address },
  )
  return data[0]?.value
}

async function values(request: APIRequestContext, addresses: string[]) {
  return Object.fromEntries(
    await Promise.all(
      addresses.map(async (a) => [a, await value(request, a)] as const),
    ),
  )
}

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number }[],
) {
  await tool(request, 'osc_set_parameter', { params })
}

/** Outputs 9-16, which card block 25-32 carries. */
const OUTPUTS_9_16 = Array.from(
  { length: 8 },
  (_, i) => `/outputs/main/${String(9 + i).padStart(2, '0')}/src`,
)

/**
 * The demo scene's routing (the card carries the inputs on 1-16 and outputs on 17-32), with outputs 9-16 off, so a
 * monitor patches Main L/R to two of them.
 */
async function demoRouting(request: APIRequestContext) {
  await set(request, [
    { address: '/config/routing/routswitch', value: 'REC' },
    { address: '/config/routing/CARD/1-8', value: 'AN1-8' },
    { address: '/config/routing/CARD/9-16', value: 'AN9-16' },
    { address: '/config/routing/CARD/17-24', value: 'OUT1-8' },
    { address: CARD_25, value: 'OUT9-16' },
    ...OUTPUTS_9_16.map((address) => ({ address, value: 0 })),
  ])
}

/** The outputs Main L/R reaches the card through, as the monitor's plan requires them. */
const outputsOf = (plan: Plan) =>
  Object.keys(plan.requires).filter((a) => a.startsWith('/outputs/'))

async function endRecording(request: APIRequestContext, id: string) {
  await tool(request, 'recording_stop', {})
  await tool(request, 'recording_delete', { recordingId: id })
}

test.describe('Mixing: a recording always wins over Monitor audio (practice mixer, X32)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    await demoRouting(request)
    await tool(request, 'usb_routing_restore', { discard: true })
  })

  test.afterEach(async ({ request }) => {
    await request.post('/api/mixing/tools/recording_stop', { data: {} })
    await request.post('/api/mixing/tools/monitor_routing_release', {
      data: MAIN,
    })
    await demoRouting(request)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('a monitor released mid-take leaves what the recording records, and the recording puts it back when it ends', async ({
    request,
  }) => {
    const planned = await tool<Plan>(request, 'monitor_routing_plan', MAIN)
    const outputs = outputsOf(planned)
    expect(outputs.length).toBeGreaterThan(0)
    const before = await values(request, outputs)
    await tool(request, 'monitor_routing_apply', MAIN)
    const monitored = await values(request, outputs)
    expect(monitored).not.toEqual(before)

    const started = await tool<Started>(request, 'recording_start', {
      name: 'Wins: release',
      routing: 'apply',
    })
    try {
      // The recording keeps the monitor's block, so its tracks there record the monitor: the plan says so.
      const held = await tool<Plan>(request, 'monitor_routing_plan', MAIN)
      expect(held.held).toBe(true)
      expect(held.warnings).toContainEqual(
        expect.objectContaining({
          key: 'warning.monitorRecorded',
          params: expect.objectContaining({
            holder: expect.objectContaining({ key: 'label.recordingHolder' }),
          }),
        }),
      )

      const released = await tool<{
        handedOver: { address: string; to: Text }[]
        complete: boolean
      }>(request, 'monitor_routing_release', MAIN)
      expect(released.complete).toBe(true)
      for (const address of outputs) {
        expect(released.handedOver).toContainEqual({
          address,
          to: expect.objectContaining({ key: 'label.recordingHolder' }),
        })
      }
      // Nothing a track records changed mid-take.
      expect(await values(request, outputs)).toEqual(monitored)
      expect(await value(request, CARD_25)).toBe('OUT9-16')
      const { pending } = await tool<{
        pending: { ownerId: string; before: Record<string, unknown> }[]
      }>(request, 'usb_routing_pending')
      const point = pending.find((p) => p.ownerId === started.recording.id)
      expect(point?.before).toMatchObject(before)
    } finally {
      await endRecording(request, started.recording.id)
    }
    // The recording put the outputs back as they were before the monitor.
    expect(await values(request, outputs)).toEqual(before)
    // Nothing of this take is left to put back (a run that failed earlier may have left its own).
    const { pending } = await tool<{ pending: { ownerId: string }[] }>(
      request,
      'usb_routing_pending',
    )
    expect(pending.filter((p) => p.ownerId === started.recording.id)).toEqual(
      [],
    )
  })

  test('a monitor set again where a recording now holds the console is refused, and the track keeps what it records', async ({
    request,
  }) => {
    const applied = await tool<Plan>(request, 'monitor_routing_plan', MAIN)
    await tool(request, 'monitor_routing_apply', MAIN)
    const [lost] = outputsOf(applied)
    if (!lost) throw new Error('Main L/R reaches the card through no output')
    const started = await tool<Started>(request, 'recording_start', {
      name: 'Wins: set again',
      routing: 'apply',
    })
    try {
      // The console lost one of the monitor's outputs (a scene load): the recording records it as it is now.
      await set(request, [{ address: lost, value: 0 }])
      const held = await tool<Plan>(request, 'monitor_routing_plan', MAIN)
      expect(held.held).toBe(true)
      expect(held.changes.map((c) => c.address)).toContain(lost)
      expect(held.conflicts).toContainEqual(
        expect.objectContaining({
          key: 'conflict.needsOther',
          params: expect.objectContaining({
            address: lost,
            holder: expect.objectContaining({ key: 'label.recordingHolder' }),
          }),
        }),
      )
      const refused = await request.post(
        '/api/mixing/tools/monitor_routing_apply',
        { data: MAIN },
      )
      expect(refused.ok(), await refused.text()).toBe(false)
      expect(await value(request, lost)).toBe(0)
    } finally {
      await endRecording(request, started.recording.id)
    }
  })

  test('a second monitor never repatches an output a recording records', async ({
    request,
  }) => {
    await tool(request, 'monitor_routing_apply', MAIN)
    const started = await tool<Started>(request, 'recording_start', {
      name: 'Wins: outputs',
      routing: 'apply',
    })
    try {
      // Card block 25-32 carries outputs 9-16 and every one of its channels is a track now.
      expect(
        started.recording.routing.changed.map((c) => c.address),
      ).not.toContain(CARD_25)
      const recorded = OUTPUTS_9_16
      const before = await values(request, recorded)
      const bus = { mix: { kind: 'bus', number: 1 } }
      const plan = await request.post(
        '/api/mixing/tools/monitor_routing_plan',
        {
          data: bus,
        },
      )
      if (plan.ok()) {
        const { data } = (await plan.json()) as { data: Plan }
        for (const change of data.changes) {
          expect(recorded).not.toContain(change.address)
        }
      }
      await request.post('/api/mixing/tools/monitor_routing_apply', {
        data: bus,
      })
      expect(await values(request, recorded)).toEqual(before)
      await request.post('/api/mixing/tools/monitor_routing_release', {
        data: bus,
      })
    } finally {
      await endRecording(request, started.recording.id)
    }
  })

  test('a recording and a monitor started together never take each other’s card block', async ({
    request,
  }) => {
    // Three takes, each opening the card and waiting for its audio: about 10 s a round on a busy machine.
    test.setTimeout(90_000)
    for (let round = 0; round < 3; round++) {
      const [recordingRes, monitorRes] = await Promise.all([
        request.post('/api/mixing/tools/recording_start', {
          data: { name: `Wins: race ${round}`, routing: 'apply' },
        }),
        request.post('/api/mixing/tools/monitor_routing_apply', { data: MAIN }),
      ])
      expect(recordingRes.status(), await recordingRes.text()).toBe(200)
      const started = (await recordingRes.json()).data as Started
      const changed = started.recording.routing.changed.map((c) => c.address)
      if (monitorRes.ok()) {
        // The monitor went first: the recording kept its block.
        expect(changed).not.toContain(CARD_25)
        expect(await value(request, CARD_25)).toBe('OUT9-16')
      } else {
        // The recording went first: the monitor found every block recorded.
        expect(changed).toContain(CARD_25)
        expect(await value(request, CARD_25)).toBe('AN25-32')
      }
      await endRecording(request, started.recording.id)
      await request.post('/api/mixing/tools/monitor_routing_release', {
        data: MAIN,
      })
      await demoRouting(request)
    }
  })
})
