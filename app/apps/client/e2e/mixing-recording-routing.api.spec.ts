import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The routing a recording or a playback changes, and puts back: on the
 * practice mixer (an X32) the multitrack changes usb_routing_get offers,
 * usb_routing_set "playback" with its restore point (usb_routing_pending),
 * and usb_routing_restore writing it back through the change log; on an XR18
 * emulator the recording plan's suggestions and the choice recording_settings
 * remembers.
 */

test.describe.configure({ mode: 'serial' })

interface RoutingChange {
  address: string
  value: string | number
  from?: string | number
}

interface RoutingRestore {
  consoleId: string
  label: string
  before: Record<string, string | number>
  owner: 'playback' | 'recording'
  fromEarlierRun: boolean
}

interface Proposal {
  id: string
  usb: number
  before: string
  after: string
  changes: RoutingChange[]
  decided?: 'approved' | 'declined'
}

interface UsbRouting {
  consoleId: string
  mixerType: 'x32' | 'xair'
  channelsOnUsb: number[]
  multitrackReady: boolean
  multitrackChanges: RoutingChange[]
  pendingRestore: RoutingRestore | null
  recording?: {
    proposals: Proposal[]
    kept: { usb: number; label: string }[]
    tracks: { usb: number; name: string }[]
    table: { usb: number; now: string; after: string; changes: string[] }[]
    prefs: { approved: { id: string }[]; declined: string[] } | null
  }
}

interface Change {
  source: string
  reason: string | null
  change: { param: string; value: unknown }
  after: unknown
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), await res.text()).toBe(200)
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

const routing = (request: APIRequestContext) =>
  tool<UsbRouting>(request, 'usb_routing_get')

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number | boolean }[],
) {
  await tool(request, 'osc_set_parameter', { params })
}

test.describe('Mixing: recording and playback routing on the practice mixer (X32)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    // The demo scene's routing: the card carries the inputs on 1-16 and outputs on 17-32.
    await set(request, [
      { address: '/config/routing/routswitch', value: 'REC' },
      { address: '/config/routing/IN/1-8', value: 'AN1-8' },
      { address: '/config/routing/CARD/1-8', value: 'AN1-8' },
      { address: '/config/routing/CARD/9-16', value: 'AN9-16' },
      { address: '/config/routing/CARD/17-24', value: 'OUT1-8' },
      { address: '/config/routing/CARD/25-32', value: 'OUT9-16' },
    ])
    await tool(request, 'usb_routing_restore', { discard: true })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('usb_routing_get offers the multitrack changes', async ({ request }) => {
    const usb = await routing(request)
    expect(usb.mixerType).toBe('x32')
    expect(usb.multitrackReady).toBe(false)
    expect(usb.pendingRestore).toBeNull()
    expect(
      usb.multitrackChanges.map(({ address, value, from }) => ({
        address,
        value,
        from,
      })),
    ).toEqual([
      {
        address: '/config/routing/CARD/17-24',
        value: 'AN17-24',
        from: 'OUT1-8',
      },
      {
        address: '/config/routing/CARD/25-32',
        value: 'AN25-32',
        from: 'OUT9-16',
      },
    ])
  })

  test('playback switches channels to USB with a restore point, and the restore puts them back', async ({
    request,
  }) => {
    const dry = await tool<{
      dryRun: boolean
      changes: RoutingChange[]
      channels: number[]
      notes?: { key: string; params?: Record<string, unknown> }[]
    }>(request, 'usb_routing_set', {
      preset: 'playback',
      channels: [1, 2],
      dryRun: true,
    })
    expect(dry.changes).toEqual([
      expect.objectContaining({
        address: '/config/routing/IN/1-8',
        value: 'CARD1-8',
        from: 'AN1-8',
      }),
    ])
    expect(dry.channels).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(dry.notes?.[0]).toMatchObject({
      key: 'note.playbackBlocks',
      params: { count: 6, list: '3-8' },
    })
    expect((await routing(request)).channelsOnUsb).toEqual([])

    await tool(request, 'usb_routing_set', {
      preset: 'playback',
      channels: [1, 2],
    })
    const switched = await routing(request)
    expect(switched.channelsOnUsb).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(switched.pendingRestore).toMatchObject({
      label: 'Channels 1-2 on USB',
      owner: 'playback',
      before: { '/config/routing/IN/1-8': 'AN1-8' },
      fromEarlierRun: false,
    })

    const { pending } = await tool<{ pending: RoutingRestore[] }>(
      request,
      'usb_routing_pending',
    )
    expect(
      pending.find((p) => p.consoleId === switched.consoleId),
    ).toMatchObject({
      owner: 'playback',
      before: { '/config/routing/IN/1-8': 'AN1-8' },
    })

    const restore = await tool<{
      complete: boolean
      restored: { address: string; value: string; verified: boolean }[]
    }>(request, 'usb_routing_restore')
    expect(restore.complete).toBe(true)
    expect(restore.restored).toEqual([
      { address: '/config/routing/IN/1-8', value: 'AN1-8', verified: true },
    ])
    const back = await routing(request)
    expect(back.channelsOnUsb).toEqual([])
    expect(back.pendingRestore).toBeNull()
    const after = await tool<{ pending: RoutingRestore[] }>(
      request,
      'usb_routing_pending',
    )
    expect(after.pending.some((p) => p.consoleId === back.consoleId)).toBe(
      false,
    )

    // Both writes are in the change log: the switch, and its putting back.
    const res = await request.get('/api/mixing/changes?limit=50')
    const { changes } = (await res.json()).data as { changes: Change[] }
    const writes = changes.filter(
      (c) => c.change.param === '/config/routing/IN/1-8',
    )
    expect(writes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          source: 'operator',
          reason: 'Channels 1-2 on USB',
          after: 'CARD1-8',
        }),
        expect.objectContaining({
          source: 'undo',
          reason: 'Put back: Channels 1-2 on USB',
          after: 'AN1-8',
        }),
      ]),
    )
  })

  test('a recording keeps the card block a monitor holds, and names it', async ({
    request,
  }) => {
    await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
    const started = await tool<{
      recording: { id: string; routing: { changed: RoutingChange[] } }
      notes: { key: string; params?: Record<string, unknown> }[]
    }>(request, 'recording_start', { name: 'Monitor kept', routing: 'apply' })
    try {
      expect(started.recording.routing.changed.map((c) => c.address)).toEqual([
        '/config/routing/CARD/17-24',
      ])
      expect(started.notes).toContainEqual(
        expect.objectContaining({
          key: 'note.keptForHolder',
          params: expect.objectContaining({
            holder: expect.objectContaining({ key: 'label.monitorHolder' }),
          }),
        }),
      )
      expect(await value(request, '/config/routing/CARD/25-32')).toBe('OUT9-16')
    } finally {
      await tool(request, 'recording_stop', {})
      await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
      await tool(request, 'recording_delete', {
        recordingId: started.recording.id,
      })
    }
    expect(await value(request, '/config/routing/CARD/25-32')).toBe('OUT9-16')
  })

  test("a monitor's plan sees a running recording's card blocks", async ({
    request,
  }) => {
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_start',
      { name: 'Monitor waits', routing: 'apply' },
    )
    try {
      expect(await value(request, '/config/routing/CARD/25-32')).toBe('AN25-32')
      // Without the recording's claim it would move card block 25-32 to Main L/R; every block is recorded now.
      const plan = await request.post(
        '/api/mixing/tools/monitor_routing_plan',
        { data: { mix: { kind: 'main' } } },
      )
      expect(plan.status()).toBe(400)
      expect((await plan.json()).error).toContain('No card block is free')
      const refused = await request.post(
        '/api/mixing/tools/monitor_routing_apply',
        { data: { mix: { kind: 'main' } } },
      )
      expect(refused.ok()).toBe(false)
      expect(await value(request, '/config/routing/CARD/25-32')).toBe('AN25-32')
    } finally {
      await tool(request, 'recording_stop', {})
      await tool(request, 'recording_delete', {
        recordingId: started.recording.id,
      })
    }
  })
})

test.describe('Mixing: the recording plan on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/03/config/name', 'Pastor')
    emulator.mixer.send('/ch/05/config/name', 'Piano')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
    // USB 1-16 carry Ch 1-16 at their input, except USB 5, which carries Ch 4 again; USB 17-18 the main mix.
    const sends = Array.from({ length: 18 }, (_, i) => {
      const usb = String(i + 1).padStart(2, '0')
      const src = i === 4 ? 3 : i < 16 ? i : 36 + (i - 16)
      return [
        { address: `/routing/usb/${usb}/src`, value: src },
        { address: `/routing/usb/${usb}/pos`, value: 'IN' },
      ]
    }).flat()
    await set(request, sends)
    await tool(request, 'recording_settings', { forget: true })
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('plans the tracks, keeps the main mix and suggests the missing channel', async ({
    request,
  }) => {
    const usb = await routing(request)
    expect(usb.mixerType).toBe('xair')
    expect(usb.multitrackReady).toBe(false)
    const plan = usb.recording
    expect(plan?.kept.map((k) => [k.usb, k.label])).toEqual([
      [17, 'Main L'],
      [18, 'Main R'],
    ])
    expect(plan?.tracks.find((t) => t.usb === 3)?.name).toBe('Pastor')
    expect(plan?.proposals).toEqual([
      expect.objectContaining({
        id: 'add:5@5',
        usb: 5,
        before: 'Ch 4 (In 4), input',
        after: "Ch 5 'Piano' (In 5), input",
        changes: [
          expect.objectContaining({
            address: '/routing/usb/05/src',
            value: 4,
            from: 3,
          }),
        ],
      }),
    ])
    expect(plan?.table[0]).toMatchObject({ usb: 5, changes: ['add:5@5'] })
    expect(plan?.prefs).toBeNull()
    expect(usb.multitrackChanges).toEqual([
      expect.objectContaining({ address: '/routing/usb/05/src', value: 4 }),
    ])
  })

  test('recording_settings remembers an approval, and forgets it', async ({
    request,
  }) => {
    const approved = await tool<UsbRouting>(request, 'recording_settings', {
      approve: ['add:5@5'],
    })
    expect(approved.recording?.prefs?.approved.map((a) => a.id)).toEqual([
      'add:5@5',
    ])
    expect(approved.recording?.proposals[0]?.decided).toBe('approved')
    expect(approved.multitrackReady).toBe(true)

    const forgotten = await tool<UsbRouting>(request, 'recording_settings', {
      forget: true,
    })
    expect(forgotten.recording?.prefs).toBeNull()
    expect(forgotten.recording?.proposals[0]?.decided).toBeUndefined()
    expect(forgotten.multitrackReady).toBe(false)
  })

  test('recording_settings refuses an id the plan does not suggest', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/recording_settings', {
      data: { approve: ['add:9@9'] },
    })
    expect(res.status()).toBe(400)
  })
})
