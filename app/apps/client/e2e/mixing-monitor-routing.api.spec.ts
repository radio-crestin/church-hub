import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Monitor routing (service/mixing/monitor/): a mix put on the console's USB
 * sends so this computer can stream it to phones, through its tools
 * monitor_routing_plan / _apply / _release / _status. On an XR18 emulator
 * a bus and Main L/R each take free USB sends (post-fader); on the practice
 * mixer (an X32) Main L/R reaches the card through two outputs. Apply is one
 * change-log group and release puts back exactly what it overwrote.
 */

test.describe.configure({ mode: 'serial' })

interface Plan {
  mixKey: string
  label: string
  usbChannels: number[]
  changes: { address: string; value: string | number }[]
  notes: { key: string; params?: Record<string, unknown> }[]
  conflicts: unknown[]
  held: boolean
}

interface Status {
  routings: { mixKey: string; usbChannels: number[]; state: string }[]
  mixes?: {
    mixKey: string
    label: string
    usbChannels: number[]
    held: boolean
  }[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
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

const set = (
  request: APIRequestContext,
  params: { address: string; value: string | number }[],
) => tool(request, 'osc_set_parameter', { params })

const status = (request: APIRequestContext) =>
  tool<Status>(request, 'monitor_routing_status', {})

const usbSrc = (usb: number) =>
  `/routing/usb/${String(usb).padStart(2, '0')}/src`

test.describe('Mixing: monitor routing on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/bus/2/config/name', 'Iosif IEM')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('plans a bus on a free USB send without changing anything', async ({
    request,
  }) => {
    const plan = await tool<Plan>(request, 'monitor_routing_plan', {
      mix: { kind: 'bus', number: 2 },
    })
    expect(plan.label).toBe("Bus 2 'Iosif IEM'")
    expect(plan.usbChannels).toHaveLength(1)
    expect(plan.held).toBe(false)
    expect(plan.conflicts).toEqual([])
    const usb = plan.usbChannels[0] as number
    expect(plan.changes).toContainEqual(
      expect.objectContaining({ address: usbSrc(usb), value: 27 }),
    )
    expect(Number(await value(request, usbSrc(usb)))).not.toBe(27)
    const now = await status(request)
    expect(now.routings).toEqual([])
    expect(now.mixes?.find((m) => m.mixKey === 'bus-2')?.usbChannels).toEqual(
      [],
    )
  })

  test('applies it as one undoable group, and release puts the send back', async ({
    request,
  }) => {
    const plan = await tool<Plan>(request, 'monitor_routing_plan', {
      mix: { kind: 'bus', number: 2 },
    })
    const usb = plan.usbChannels[0] as number
    const before = await value(request, usbSrc(usb))
    const applied = await tool<{ complete: boolean; usbChannels: number[] }>(
      request,
      'monitor_routing_apply',
      { mix: { kind: 'bus', number: 2 } },
    )
    expect(applied.complete).toBe(true)
    expect(applied.usbChannels).toEqual([usb])
    expect(Number(await value(request, usbSrc(usb)))).toBe(27)
    let now = await status(request)
    expect(now.routings).toEqual([
      expect.objectContaining({
        mixKey: 'bus-2',
        usbChannels: [usb],
        state: 'ok',
      }),
    ])
    expect(now.mixes?.find((m) => m.mixKey === 'bus-2')).toEqual(
      expect.objectContaining({ usbChannels: [usb], held: true }),
    )

    // Again: nothing to change.
    const again = await tool<{ applied: unknown[] }>(
      request,
      'monitor_routing_apply',
      { mix: { kind: 'bus', number: 2 } },
    )
    expect(again.applied).toEqual([])

    // Main L/R takes two other sends, never bus 2's.
    const main = await tool<{ usbChannels: number[] }>(
      request,
      'monitor_routing_apply',
      { mix: { kind: 'main' } },
    )
    expect(main.usbChannels).toHaveLength(2)
    expect(main.usbChannels).not.toContain(usb)
    expect(
      Number(await value(request, usbSrc(main.usbChannels[0] as number))),
    ).toBe(36)
    expect(
      Number(await value(request, usbSrc(main.usbChannels[1] as number))),
    ).toBe(37)

    const released = await tool<{ released: boolean; complete: boolean }>(
      request,
      'monitor_routing_release',
      { mix: { kind: 'bus', number: 2 } },
    )
    expect(released).toEqual(
      expect.objectContaining({ released: true, complete: true }),
    )
    expect(String(await value(request, usbSrc(usb)))).toBe(String(before))
    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    now = await status(request)
    expect(now.routings).toEqual([])
  })

  test('a mix already on USB needs no change', async ({ request }) => {
    await set(request, [{ address: usbSrc(5), value: 28 }])
    const plan = await tool<Plan>(request, 'monitor_routing_plan', {
      mix: { kind: 'bus', number: 3 },
    })
    expect(plan.usbChannels).toEqual([5])
    expect(plan.changes).toEqual([])
    expect(plan.notes[0]).toMatchObject({
      key: 'note.monitorOnUsb',
      params: { usb: { key: 'label.usb', params: { list: '5' } } },
    })
  })
})

test.describe('Mixing: monitor routing on the practice mixer (X32)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('Main L/R reaches the card through two outputs, and release restores them', async ({
    request,
  }) => {
    // Every card block carries inputs: Main L/R isn't on USB.
    await set(
      request,
      ['1-8', '9-16', '17-24', '25-32'].map((block) => ({
        address: `/config/routing/CARD/${block}`,
        value: `AN${block}`,
      })),
    )
    const plan = await tool<Plan>(request, 'monitor_routing_plan', {
      mix: { kind: 'main' },
    })
    expect(plan.usbChannels).toHaveLength(2)
    // The mock's XLR outputs 15-16 play Main L/R already: only a card block moves to carry them.
    expect(plan.usbChannels).toEqual([31, 32])
    expect(plan.changes).toEqual([
      expect.objectContaining({
        address: '/config/routing/CARD/25-32',
        value: 'OUT9-16',
        from: 'AN25-32',
      }),
    ])
    await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
    expect(await value(request, '/config/routing/CARD/25-32')).toBe('OUT9-16')
    const now = await status(request)
    expect(now.mixes?.find((m) => m.mixKey === 'main')?.usbChannels).toEqual(
      plan.usbChannels,
    )

    await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
    expect(await value(request, '/config/routing/CARD/25-32')).toBe('AN25-32')
    expect((await status(request)).routings).toEqual([])
  })

  test('a solo loop heard on USB 31-32 keeps its card block: Main L/R takes another', async ({
    request,
  }) => {
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const deviceId = consoles.find((c) => c.active)?.id
    await tool(request, 'device_update', {
      deviceId,
      soloLoop: { channels: [31, 32] },
    })
    try {
      const plan = await tool<Plan>(request, 'monitor_routing_plan', {
        mix: { kind: 'main' },
      })
      expect(plan.conflicts).toEqual([])
      expect(plan.usbChannels).not.toContain(31)
      expect(plan.usbChannels).not.toContain(32)
      expect(plan.changes.map((c) => c.address)).not.toContain(
        '/config/routing/CARD/25-32',
      )
      await tool(request, 'monitor_routing_apply', { mix: { kind: 'main' } })
      expect(await value(request, '/config/routing/CARD/25-32')).toBe('AN25-32')
      await tool(request, 'monitor_routing_release', { mix: { kind: 'main' } })
      expect((await status(request)).routings).toEqual([])
    } finally {
      await tool(request, 'device_update', { deviceId, soloLoop: null })
    }
  })
})
