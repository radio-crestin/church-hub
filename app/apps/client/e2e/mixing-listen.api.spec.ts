import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * Listen on the practice mixer: one strip soloed alone on the phones, the
 * person's own solos cleared and put back when it ends, a listen moved to
 * another strip, PFL/AFL, and what would feed the solo loop into itself
 * refused before anything is written.
 */

test.describe.configure({ mode: 'serial' })

async function value(request: APIRequestContext, address: string) {
  const res = await request.post('/api/mixing/tools/osc_get_parameter', {
    data: { address },
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data[0].value as string | number | boolean
}

const solo = (request: APIRequestContext, sw: number) =>
  value(request, `/-stat/solosw/${String(sw).padStart(2, '0')}`)

async function set(
  request: APIRequestContext,
  params: { address: string; value: string | number }[],
) {
  const res = await request.post('/api/mixing/tools/osc_set_parameter', {
    data: { params },
  })
  expect(res.status(), await res.text()).toBe(200)
}

interface Kept {
  id: string
  name: string
  durationMs: number
  listen: unknown
}

async function recordings(request: APIRequestContext) {
  const res = await request.post('/api/mixing/tools/recording_list', {
    data: {},
  })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data.recordings as Kept[]
}

test.describe('Mixing: Listen (practice mixer)', () => {
  test.beforeAll(async ({ request }) => {
    expect((await connectFreshPracticeMixer(request)).status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await request.delete('/api/mixing/listen')
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const id = consoles.find((c) => c.active)?.id
    await request.post('/api/mixing/tools/device_update', {
      data: { deviceId: id, soloLoop: null },
    })
    await request.post('/api/mixing/disconnect')
  })

  test("solos one strip alone, and puts the person's solos back after", async ({
    request,
  }) => {
    await set(request, [{ address: '/-stat/solosw/02', value: 'ON' }])
    expect(
      (await (await request.get('/api/mixing/listen')).json()).data,
    ).toBeNull()

    const res = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/05', mode: 'pfl' },
    })
    expect(res.status(), await res.text()).toBe(200)
    expect((await res.json()).data).toMatchObject({
      strip: 'ch/05',
      label: 'Ch 5',
      mode: 'pfl',
      clearedSolos: ['Ch 2'],
    })
    await expect.poll(() => solo(request, 2)).toBe(false)
    await expect.poll(() => solo(request, 5)).toBe(true)
    await expect.poll(() => value(request, '/config/solo/chmode')).toBe('PFL')

    // Moving to bus 1 (X32 switch 49) keeps the solos remembered from the first.
    const moved = await request.post('/api/mixing/listen', {
      data: { strip: 'bus/01' },
    })
    expect((await moved.json()).data).toMatchObject({
      label: 'Bus 1',
      clearedSolos: ['Ch 2'],
    })
    await expect.poll(() => solo(request, 5)).toBe(false)
    await expect.poll(() => solo(request, 49)).toBe(true)

    const ended = await request.delete('/api/mixing/listen')
    expect((await ended.json()).data.restoreFailed).toEqual([])
    await expect.poll(() => solo(request, 49)).toBe(false)
    await expect.poll(() => solo(request, 2)).toBe(true)
    expect(
      (await (await request.get('/api/mixing/listen')).json()).data,
    ).toBeNull()
    await set(request, [{ address: '/-stat/solosw/02', value: 'OFF' }])
  })

  test('refuses a strip with no solo switch, and what would feed the solo loop into itself', async ({
    request,
  }) => {
    const none = await request.post('/api/mixing/listen', {
      data: { strip: 'fx/1' },
    })
    expect(none.status()).toBe(400)
    expect(await none.text()).toContain('has no solo switch')

    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const id = consoles.find((c) => c.active)?.id
    await set(request, [
      { address: '/ch/31/mix/st', value: 'OFF' },
      { address: '/ch/32/mix/st', value: 'OFF' },
      { address: '/ch/31/mix/03/level', value: -90 },
      { address: '/ch/32/mix/03/level', value: -6 },
    ])
    await request.post('/api/mixing/tools/device_update', {
      data: { deviceId: id, soloLoop: { channels: [31, 32] } },
    })
    const loop = await request.post('/api/mixing/listen', {
      data: { strip: 'ch/31' },
    })
    expect(loop.status()).toBe(400)
    expect(await loop.text()).toContain('Ch 31 is the solo loop itself')

    const bus = await request.post('/api/mixing/listen', {
      data: { strip: 'bus/03' },
    })
    expect(bus.status()).toBe(400)
    expect(await bus.text()).toContain('Ch 32 (the solo loop) sends to bus 3')
    await expect.poll(() => solo(request, 51)).toBe(false)
  })

  test('the listen tool hears the loop through the audio process, and puts the solos back', async ({
    request,
  }) => {
    // The loop from the test above, made safe again; card block 25-32 carries its sockets to USB 31-32,
    // which the practice mixer's own card (picked by itself) plays the room on.
    await set(request, [
      { address: '/ch/32/mix/03/level', value: -90 },
      { address: '/config/routing/CARD/25-32', value: 'AN25-32' },
      { address: '/-stat/solosw/02', value: 'ON' },
    ])
    const res = await request.post('/api/mixing/tools/listen', {
      data: { strip: 'ch/05', seconds: 1 },
    })
    expect(res.status(), await res.text()).toBe(200)
    const heard = (await res.json()).data
    expect(heard).toMatchObject({
      target: { strip: 'ch/05', label: 'Ch 5' },
      loop: { channels: [31, 32], label: 'Ch 31-32', usbSends: [31, 32] },
      solo: { clearedAndPutBack: ['Ch 2'] },
    })
    // The practice card plays the room on inputs 31-32: heard, well under clipping.
    expect(heard.levels.peakDbfs).toBeGreaterThan(-70)
    expect(heard.levels.peakDbfs).toBeLessThan(-6)
    expect(heard.findings).not.toContain('Silent at the loop.')
    expect(heard.seconds).toBeGreaterThan(0.5)
    expect(heard.spectrum.length).toBeGreaterThan(5)
    // What it heard is kept as a recording by default, for the analysis tools.
    expect(heard).toMatchObject({
      recordingId: expect.any(String),
      openWith: 'recording_analyze / recording_spectrogram',
    })
    await expect.poll(() => solo(request, 5)).toBe(false)
    await expect.poll(() => solo(request, 2)).toBe(true)
    expect(
      (await (await request.get('/api/mixing/listen')).json()).data,
    ).toBeNull()

    // With no USB send carrying the loop (moved by a call that confirms it), nothing is soloed.
    await set(request, [{ address: '/-stat/solosw/02', value: 'OFF' }])
    const moved = await request.post('/api/mixing/tools/osc_set_parameter', {
      data: {
        params: [{ address: '/config/routing/CARD/25-32', value: 'OUT1-8' }],
        confirm: true,
      },
    })
    expect((await moved.json()).data.applied).toHaveLength(1)
    const deaf = await request.post('/api/mixing/tools/listen', {
      data: { strip: 'ch/05', seconds: 1 },
    })
    expect(deaf.status()).toBe(400)
    expect(await deaf.text()).toContain('No USB send carries Ch 31-32')
    await expect.poll(() => solo(request, 5)).toBe(false)
  })
  test('keeps what it heard as a Listen recording, none with record false, and is refused while a recording runs', async ({
    request,
  }) => {
    await request.post('/api/mixing/tools/osc_set_parameter', {
      data: {
        params: [{ address: '/config/routing/CARD/25-32', value: 'AN25-32' }],
        confirm: true,
      },
    })
    const named = await request.post('/api/mixing/tools/listen', {
      data: { strip: 'ch/05', seconds: 1, mode: 'afl', name: '  Kick check ' },
    })
    expect(named.status(), await named.text()).toBe(200)
    const { recordingId } = (await named.json()).data as { recordingId: string }
    const kept = (await recordings(request)).find((r) => r.id === recordingId)
    expect(kept).toMatchObject({
      name: 'Kick check',
      status: 'done',
      tracks: [
        { index: 31, name: 'Solo loop L', channels: [31] },
        { index: 32, name: 'Solo loop R', channels: [32] },
      ],
      routing: { changed: [] },
      listen: {
        target: {
          kind: 'channel',
          number: 5,
          label: 'Ch 5',
          soloSwitch: 5,
        },
        soloSettings: 'AFL: after the fader',
        loop: { channels: [31, 32], usbSends: [31, 32] },
        named: true,
      },
    })
    expect(kept?.durationMs).toBeGreaterThan(500)
    await expect.poll(() => solo(request, 5)).toBe(false)

    // Left unnamed, it is named after the strip.
    const unnamed = await request.post('/api/mixing/tools/listen', {
      data: { strip: 'ch/05', seconds: 1 },
    })
    const unnamedId = (await unnamed.json()).data.recordingId as string
    expect(
      (await recordings(request)).find((r) => r.id === unnamedId),
    ).toMatchObject({
      name: 'Listen: Ch 5',
      listen: {
        soloSettings: "the console's own PFL/AFL setting",
        named: false,
      },
    })

    // record: false hears it all the same and keeps nothing.
    const count = (await recordings(request)).length
    const unkept = await request.post('/api/mixing/tools/listen', {
      data: { strip: 'ch/05', seconds: 1, record: false },
    })
    expect(unkept.status(), await unkept.text()).toBe(200)
    const unkeptData = (await unkept.json()).data
    expect(unkeptData.recordingId).toBeUndefined()
    expect(unkeptData.levels.peakDbfs).toBeGreaterThan(-70)
    expect(await recordings(request)).toHaveLength(count)

    // A multitrack recording holds the console: the take is refused before any solo moves.
    const started = await request.post('/api/mixing/tools/recording_start', {
      data: { name: 'Sunday', routing: 'keep' },
    })
    expect(started.status(), await started.text()).toBe(200)
    const sunday = (await started.json()).data.recording.id as string
    try {
      const busy = await request.post('/api/mixing/tools/listen', {
        data: { strip: 'ch/05', seconds: 1 },
      })
      expect(busy.status()).toBe(409)
      expect((await busy.json()).data.text).toEqual({
        key: 'busy.recording',
        params: { name: 'Sunday' },
      })
      expect(await solo(request, 5)).toBe(false)
      expect(
        (await (await request.get('/api/mixing/listen')).json()).data,
      ).toBeNull()
    } finally {
      await request.post('/api/mixing/tools/recording_stop', { data: {} })
    }
    for (const id of [recordingId, unnamedId, sunday]) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId: id },
      })
    }
  })
})
