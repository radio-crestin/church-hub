import {
  startXr18Emulator,
  type Xr18Emulator,
} from '@church-hub/mixer-osc/testing'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The shared USB routing reader (service/mixing/routing/) through its tool,
 * usb_routing_get: on the practice mixer (an X32) the card blocks and which
 * input blocks come from the card; on an XR18 emulator each USB send's
 * source, tap and channel name, and the channels that play USB.
 */

test.describe.configure({ mode: 'serial' })

interface UsbRouting {
  mixerType: 'x32' | 'xair'
  channelsOnUsb: number[]
  usbSends: { output: string; source: string; tap?: string }[]
}

async function routing(request: APIRequestContext): Promise<UsbRouting> {
  const res = await request.post('/api/mixing/tools/usb_routing_get', {
    data: {},
  })
  expect(res.status()).toBe(200)
  return (await res.json()).data
}

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number | boolean }[],
) {
  const res = await request.post('/api/mixing/tools/osc_set_parameter', {
    data: { params },
  })
  expect(res.status(), await res.text()).toBe(200)
}

test.describe('Mixing: USB routing on the practice mixer (X32)', () => {
  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('reads the card blocks, and the input blocks that come from the card', async ({
    request,
  }) => {
    await set(request, [
      { address: '/config/routing/CARD/1-8', value: 'AN1-8' },
      { address: '/config/routing/CARD/17-24', value: 'OUT1-8' },
      { address: '/config/routing/IN/9-16', value: 'CARD9-16' },
      { address: '/config/routing/routswitch', value: 'REC' },
    ])
    const usb = await routing(request)
    expect(usb.mixerType).toBe('x32')
    expect(usb.usbSends).toHaveLength(4)
    expect(usb.usbSends[0]).toEqual({ output: 'Card 1-8', source: 'AN1-8' })
    expect(usb.usbSends[2]).toEqual({ output: 'Card 17-24', source: 'OUT1-8' })
    expect(usb.channelsOnUsb).toEqual([9, 10, 11, 12, 13, 14, 15, 16])

    // Playback switches the whole input set to PLAY's blocks.
    await set(request, [
      { address: '/config/routing/PLAY/1-8', value: 'CARD1-8' },
      { address: '/config/routing/routswitch', value: 'PLAY' },
    ])
    expect((await routing(request)).channelsOnUsb).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8,
    ])
    await set(request, [
      { address: '/config/routing/routswitch', value: 'REC' },
      { address: '/config/routing/IN/9-16', value: 'AN9-16' },
      { address: '/config/routing/PLAY/1-8', value: 'AN1-8' },
    ])
  })
})

test.describe('Mixing: USB routing on an X Air (XR18 emulator)', () => {
  let emulator: Xr18Emulator

  test.beforeAll(async ({ request }) => {
    emulator = await startXr18Emulator({ ip: '127.0.0.1', port: 0 })
    emulator.mixer.send('/ch/03/config/name', 'Pastor')
    emulator.mixer.send('/ch/05/config/name', 'Piano')
    const res = await request.post('/api/mixing/connect', {
      data: { kind: 'xair', host: '127.0.0.1', port: emulator.port },
    })
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
    await emulator.close()
  })

  test('reads each USB send with its source, tap and channel name', async ({
    request,
  }) => {
    await set(request, [
      // USB 1 carries socket In 3 before any processing: channel 3 takes it.
      { address: '/routing/usb/01/src', value: 2 },
      { address: '/routing/usb/01/pos', value: 'AIN' },
      // USB 2 carries channel 5 after its fader.
      { address: '/routing/usb/02/src', value: 4 },
      { address: '/routing/usb/02/pos', value: 'POST' },
    ])
    const usb = await routing(request)
    expect(usb.mixerType).toBe('xair')
    expect(usb.usbSends).toHaveLength(18)
    expect(usb.usbSends[0]).toEqual({
      output: 'USB 1',
      source: "In 3 → Ch 3 'Pastor'",
      tap: 'AIN',
    })
    expect(usb.usbSends[1]).toEqual({
      output: 'USB 2',
      source: "Ch 5 'Piano' (In 5), post-fader",
      tap: 'POST',
    })
  })

  test('lists the channels that play from USB, and the aux return as 17-18', async ({
    request,
  }) => {
    expect((await routing(request)).channelsOnUsb).toEqual([])
    await set(request, [
      { address: '/ch/04/preamp/rtnsw', value: true },
      { address: '/rtn/aux/preamp/rtnsw', value: true },
    ])
    expect((await routing(request)).channelsOnUsb).toEqual([4, 17, 18])
    await set(request, [
      { address: '/ch/04/preamp/rtnsw', value: false },
      { address: '/rtn/aux/preamp/rtnsw', value: false },
    ])
  })
})
