import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

/**
 * Monitor routing under two people at once, and who may open which input:
 * two applies run one after the other, so two mixes never take the same
 * USB send; the stream always uses the console's own sound card, and a
 * request naming another device is refused.
 */

test.describe.configure({ mode: 'serial' })

const usbSrc = (usb: number) =>
  `/routing/usb/${String(usb).padStart(2, '0')}/src`

const tool = (
  request: APIRequestContext,
  name: string,
  input: Record<string, unknown>,
) => request.post(`/api/mixing/tools/${name}`, { data: input })

async function value(request: APIRequestContext, address: string) {
  const res = await tool(request, 'osc_get_parameter', { address })
  return (await res.json()).data[0]?.value as string | number
}

test.describe('Mixing: monitor routing races (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    for (const number of [2, 3]) {
      await tool(request, 'monitor_routing_release', {
        mix: { kind: 'bus', number },
      })
    }
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('two applies at once take two different USB sends', async ({
    request,
  }) => {
    const [bus2, bus3] = await Promise.all(
      [2, 3].map((number) =>
        tool(request, 'monitor_routing_apply', {
          mix: { kind: 'bus', number },
        }),
      ),
    )
    expect(bus2?.status(), await bus2?.text()).toBe(200)
    expect(bus3?.status(), await bus3?.text()).toBe(200)
    const [usb2] = (await bus2?.json()).data.usbChannels as number[]
    const [usb3] = (await bus3?.json()).data.usbChannels as number[]
    expect(usb2).not.toBe(usb3)
    // XR18 USB sources: bus 2 is 27, bus 3 is 28.
    expect(Number(await value(request, usbSrc(usb2 as number)))).toBe(27)
    expect(Number(await value(request, usbSrc(usb3 as number)))).toBe(28)
  })

  test("the stream refuses to name a device: it is always the console's own card", async ({
    request,
  }) => {
    const res = await request.get(
      '/api/mixing/monitor/stream?mix=main&device=default',
    )
    expect(res.status()).toBe(400)
    expect(await res.text()).toContain("`device` can't be named")
  })
})
