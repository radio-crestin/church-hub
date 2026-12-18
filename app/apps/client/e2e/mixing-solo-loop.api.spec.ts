import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The solo loop (the console's Phones out cabled back into two of its own
 * inputs) on the practice mixer: set on the saved console (device_update and
 * Settings' PUT), then every write that would feed the phones back round or
 * leave Listen deaf is skipped as `solo_loop`, whoever writes it, until the
 * call confirms it; unmuting only warns. Removing the loop lifts the guard.
 */

test.describe.configure({ mode: 'serial' })

interface Result {
  applied: { change: unknown }[]
  skipped: { skipReason: string | null }[]
  soloLoop?: { refused: string[]; warnings: string[]; confirmed: boolean }
}

async function tool(
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) {
  return request.post(`/api/mixing/tools/${name}`, { data: input })
}

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number | boolean }[],
  confirm?: boolean,
): Promise<Result> {
  const res = await tool(request, 'osc_set_parameter', {
    params,
    ...(confirm !== undefined && { confirm }),
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data
}

let consoleId = ''

test.describe('Mixing: the solo loop guard (practice mixer)', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    consoleId = consoles.find((c) => c.active)?.id ?? ''
    // The loop channels start safe: muted, off the main, sending nothing; the card carries their block.
    await set(request, [
      { address: '/ch/31/mix/on', value: 'OFF' },
      { address: '/ch/32/mix/on', value: 'OFF' },
      { address: '/ch/31/mix/st', value: 'OFF' },
      { address: '/ch/32/mix/st', value: 'OFF' },
      { address: '/config/routing/CARD/25-32', value: 'AN25-32' },
    ])
  })

  test.afterAll(async ({ request }) => {
    await tool(request, 'device_update', {
      deviceId: consoleId,
      soloLoop: null,
    })
    // The name other specs expect back.
    await request.put(`/api/mixing/consoles/${consoleId}`, {
      data: { kind: 'practice', name: 'Practice mixer' },
    })
    await request.post('/api/mixing/disconnect')
  })

  test('a loop is set on the saved console, and checked against its channels', async ({
    request,
  }) => {
    const wrong = await tool(request, 'device_update', {
      deviceId: consoleId,
      soloLoop: { channels: [40] },
    })
    expect(wrong.status()).toBe(400)
    expect(await wrong.text()).toContain('Ch 40 is not on this mixer')

    const res = await request.put(`/api/mixing/consoles/${consoleId}`, {
      data: { kind: 'practice', soloLoop: { channels: [32, 31], note: 'TRS' } },
    })
    expect(res.status()).toBe(200)
    expect((await res.json()).data.soloLoop).toEqual({
      channels: [31, 32],
      note: 'TRS',
    })
    // A rename keeps it.
    const renamed = await request.put(`/api/mixing/consoles/${consoleId}`, {
      data: { kind: 'practice', name: 'Practice' },
    })
    expect((await renamed.json()).data.soloLoop.channels).toEqual([31, 32])
  })

  test('feeding the phones back round is skipped as solo_loop, and written once confirmed', async ({
    request,
  }) => {
    const main = await set(request, [{ address: '/ch/31/mix/st', value: 'ON' }])
    expect(main.applied).toHaveLength(0)
    expect(main.skipped[0]?.skipReason).toBe('solo_loop')
    expect(main.soloLoop?.refused[0]).toContain(
      'Ch 31 is the solo loop: assigning it to the main',
    )

    // Ch 1's send moves from wherever an earlier run left it (an unchanged value is no write).
    await set(request, [{ address: '/ch/01/mix/05/level', value: -20 }])
    const send = await set(request, [
      { address: '/ch/32/mix/05/level', value: -10 },
      { address: '/ch/01/mix/05/level', value: -10 },
    ])
    expect(send.applied).toHaveLength(1)
    expect(send.skipped.map((s) => s.skipReason)).toEqual(['solo_loop'])
    expect(send.soloLoop?.refused[0]).toContain('a send to bus 5')

    const confirmed = await set(
      request,
      [{ address: '/ch/31/mix/st', value: 'ON' }],
      true,
    )
    expect(confirmed.applied).toHaveLength(1)
    expect(confirmed.soloLoop?.confirmed).toBe(true)
    await set(request, [{ address: '/ch/31/mix/st', value: 'OFF' }])
  })

  test("a person's own write is guarded too, and unmuting only warns", async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/apply', {
      data: {
        changes: [
          { target: { kind: 'channel', number: 31 }, param: 'on', value: true },
          {
            target: { kind: 'send', channel: 31, bus: 2 },
            param: 'level',
            value: 0,
          },
        ],
      },
    })
    expect(res.status()).toBe(200)
    const result = (await res.json()).data as Result
    expect(result.applied).toHaveLength(1)
    expect(result.skipped.map((s) => s.skipReason)).toEqual(['solo_loop'])
    expect(result.soloLoop?.warnings[0]).toContain('unmuting it')
    await set(request, [{ address: '/ch/31/mix/on', value: 'OFF' }])
  })

  test('re-patching the loop or moving the card block that carries it is skipped', async ({
    request,
  }) => {
    const patch = await set(request, [
      { address: '/config/routing/IN/25-32', value: 'A25-32' },
    ])
    expect(patch.soloLoop?.refused[0]).toContain(
      'Ch 31, 32 is the solo loop: input block 25-32',
    )
    const card = await set(request, [
      { address: '/config/routing/CARD/25-32', value: 'OUT1-8' },
    ])
    expect(card.skipped[0]?.skipReason).toBe('solo_loop')
    expect(card.soloLoop?.refused[0]).toContain(
      'USB send 31, 32 carries the solo loop',
    )
    // Another card block carries nothing of the loop (the demo band has it on XLR outputs 1-8).
    const other = await set(request, [
      { address: '/config/routing/CARD/17-24', value: 'AN17-24' },
    ])
    expect(other.applied).toHaveLength(1)
    expect(other.soloLoop).toBeUndefined()
  })

  test('without the loop, the same write goes through', async ({ request }) => {
    const res = await tool(request, 'device_update', {
      deviceId: consoleId,
      soloLoop: null,
    })
    expect((await res.json()).data.soloLoop).toBeUndefined()
    const main = await set(request, [{ address: '/ch/31/mix/st', value: 'ON' }])
    expect(main.applied).toHaveLength(1)
    await set(request, [{ address: '/ch/31/mix/st', value: 'OFF' }])
  })
})
