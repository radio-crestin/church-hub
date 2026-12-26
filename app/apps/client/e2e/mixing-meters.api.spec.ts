import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { rawRequest } from './helpers/raw-request'

/**
 * Meters, the analyser and spectrograms (CH-271) on the practice mixer: they
 * are pushed over /ws only to a socket that showed a ticket (issued behind
 * mixing.view) and watches them, the console streams them only while
 * someone watches, and agents read them through the service's routes.
 */

type Frame = {
  type: string
  payload: Record<string, unknown>
  /** When it came, in ms on this process's clock. */
  at: number
}

const VOX = { kind: 'channel', number: 13 } as const

function listen(baseURL: string) {
  const socket = new WebSocket(`${baseURL.replace(/^http/, 'ws')}/ws`)
  const frames: Frame[] = []
  socket.onmessage = (event) => {
    const message = JSON.parse(String(event.data)) as Frame
    if (message.type === 'mixing_meters' || message.type === 'mixing_rta') {
      frames.push({ ...message, at: performance.now() })
    }
  }
  const opened = new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve()
    socket.onerror = () => reject(new Error('The socket did not open'))
  })
  const watch = (payload: Record<string, unknown>) =>
    socket.send(JSON.stringify({ type: 'mixing_meters', payload }))
  /** The newest analyser frame: a levels frame, ticking on the same timer, may come after it. */
  const lastRta = () =>
    frames.filter((frame) => frame.type === 'mixing_rta').at(-1)?.payload
  /** The frames of the next `ms`, and how long that really took: on a busy machine, longer. */
  const over = async (ms: number) => {
    const from = frames.length
    const started = performance.now()
    await new Promise((resolve) => setTimeout(resolve, ms))
    return { came: frames.slice(from), tookMs: performance.now() - started }
  }
  return { socket, frames, opened, watch, lastRta, over }
}

/** The most frames of one kind `ms` may bring: 20 a second, and a few on their way. */
const mostFrames = (ms: number) => ms / 50 + 3

/** The middle wait between one frame and the next: a stall of the machine leaves it as it is. */
function middleGap(frames: Frame[]): number {
  const gaps = frames.slice(1).map((frame, i) => frame.at - frames[i]!.at)
  return gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)]!
}

/** How long the frames went on, from the first to the last. */
const spanMs = (frames: Frame[]) => frames.at(-1)!.at - frames[0]!.at

type LevelsPayload = {
  levels: Record<string, number | number[]>
  gr: Record<string, { gate?: number; comp?: number }>
}

/** The levels frames merged strip by strip, as the page's meter store does: a frame holds the banks that came since the last. */
function mergedLevels(frames: Frame[]): LevelsPayload {
  const merged: LevelsPayload = { levels: {}, gr: {} }
  for (const { type, payload } of frames) {
    if (type !== 'mixing_meters') continue
    const { levels, gr } = payload as LevelsPayload
    Object.assign(merged.levels, levels)
    Object.assign(merged.gr, gr)
  }
  return merged
}

async function ticket(request: APIRequestContext): Promise<string> {
  const res = await request.post('/api/mixing/meters/ticket')
  expect(res.ok()).toBe(true)
  return (await res.json()).data.ticket
}

async function streaming(request: APIRequestContext) {
  return (await (await request.get('/api/mixing/meters/streaming')).json())
    .data as { levels: boolean; rta: boolean }
}

async function write(
  request: APIRequestContext,
  param: string,
  value: number | boolean,
): Promise<void> {
  const res = await request.post('/api/mixing/apply', {
    data: { changes: [{ target: VOX, param, value }] },
  })
  expect(res.ok()).toBe(true)
}

/** The lead vocal's current value of `param`. */
async function valueOf(request: APIRequestContext, param: string) {
  const res = await request.get('/api/mixing/params?target=channel:13')
  const list = (await res.json()).data as { param: string; value: unknown }[]
  return list.find((info) => info.param === param)?.value
}

/** The last `count` analyser frames. */
const lastBins = (frames: Frame[], count: number) =>
  frames
    .filter((frame) => frame.type === 'mixing_rta')
    .slice(-count)
    .map((frame) => frame.payload.bins as number[])

/** The average of each band over the frames, so the beat evens out. */
const averageBins = (bins: number[][]) =>
  bins[0]!.map((_, i) => bins.reduce((sum, b) => sum + b[i]!, 0) / bins.length)

/**
 * The mean power from `low` to `high` Hz over the frames, in dB: wide enough
 * to hold a harmonic of any note, so the melody evens out as the beat does.
 */
function energy(bins: number[][], low: number, high: number): number {
  let sum = 0
  let count = 0
  for (const frame of bins) {
    for (let i = bandAt(low); i <= bandAt(high); i++, count++) {
      sum += 10 ** (frame[i]! / 10)
    }
  }
  return 10 * Math.log10(sum / count)
}

/** The band nearest a frequency on the analyser's log scale (20 Hz to 18.66 kHz, 100 bands). */
const bandAt = (hz: number) =>
  Math.round((Math.log(hz / 20) / Math.log(18660 / 20)) * 99)

test.describe('Mixing meters', () => {
  test.beforeEach(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.ok()).toBe(true)
  })

  test.afterAll(async ({ request }) => {
    await request.post('/api/mixing/disconnect')
  })

  test('levels reach only a watching socket with a ticket, and stop when nobody watches', async ({
    request,
    baseURL,
  }) => {
    const page = listen(baseURL as string)
    await page.opened
    try {
      page.watch({ sets: ['levels'] })
      // Ten frames' time: without a ticket, none comes.
      expect((await page.over(500)).came).toHaveLength(0)
      // An agent's level read earlier in the run (get_levels, listen) keeps them for its 10 s lease.
      await expect
        .poll(async () => (await streaming(request)).levels, {
          timeout: 15_000,
        })
        .toBe(false)

      page.watch({ sets: ['levels'], ticket: await ticket(request) })
      await expect
        .poll(() => {
          const { levels } = mergedLevels(page.frames)
          return ['ch/01', 'main/st', 'bus/01'].every(
            (strip) => strip in levels,
          )
        })
        .toBe(true)
      expect((await streaming(request)).levels).toBe(true)
      const frame = mergedLevels(page.frames)
      expect(frame.levels['ch/01']).toEqual(expect.any(Number))
      expect(frame.levels['main/st']).toEqual([
        expect.any(Number),
        expect.any(Number),
      ])
      expect(frame.levels['bus/01']).toEqual(expect.any(Number))
      expect(frame.gr['ch/01']).toEqual({
        gate: expect.any(Number),
        comp: expect.any(Number),
      })

      page.watch({ sets: [] })
      await expect
        .poll(async () => (await streaming(request)).levels)
        .toBe(false)
      expect((await page.over(400)).came).toHaveLength(0)
      const stoppedAt = page.frames.length

      // Watching again needs no new ticket: the socket showed one.
      page.watch({ sets: ['levels'] })
      await expect.poll(() => page.frames.length).toBeGreaterThan(stoppedAt)
    } finally {
      page.socket.close()
    }
    await expect.poll(async () => (await streaming(request)).levels).toBe(false)
  })

  test('a trim pushed up clips; the meter reads full scale', async ({
    request,
    baseURL,
  }) => {
    const page = listen(baseURL as string)
    await page.opened
    try {
      page.watch({ sets: ['levels'], ticket: await ticket(request) })
      await write(request, 'preamp/trim', 18)
      // Waits on the frames themselves: at +18 dB the practice mixer reaches full scale at least every 3.1 s.
      await expect
        .poll(() =>
          page.frames.some(
            (frame) =>
              (frame.payload.levels as Record<string, number>)['ch/13'] === 0,
          ),
        )
        .toBe(true)
    } finally {
      page.socket.close()
      await write(request, 'preamp/trim', 0)
    }
  })

  test('the analyser measures the watched strip after its EQ', async ({
    request,
    baseURL,
  }) => {
    // The boost below needs the strip's EQ on, whatever an earlier spec left it at.
    const eqOn = await valueOf(request, 'eq/on')
    await write(request, 'eq/on', true)
    const page = listen(baseURL as string)
    await page.opened
    try {
      page.watch({
        sets: ['rta'],
        rtaSource: 'ch/13',
        ticket: await ticket(request),
      })
      await expect.poll(() => page.frames.length).toBeGreaterThan(40)
      const rta = page.lastRta() as {
        bins: number[]
        source: string
      }
      expect(rta.bins).toHaveLength(100)
      expect(rta.source).toBe('ch/13')
      expect((await streaming(request)).rta).toBe(true)

      // A voice: at the foot of its melody (300 Hz) it is far above the rumble (30 Hz).
      // Two seconds: four notes of the practice console's melody.
      const flat = lastBins(page.frames, 40)
      const average = averageBins(flat)
      expect(average[bandAt(300)]! - average[bandAt(30)]!).toBeGreaterThan(10)

      // Boosting the 2.5 kHz band lifts the analyser there, against the melody's notes (200 Hz – 1.2 kHz).
      await write(request, 'eq/3/g', 12)
      const before = page.frames.length
      await expect.poll(() => page.frames.length).toBeGreaterThan(before + 40)
      const boosted = lastBins(page.frames, 40)
      const lift = (bins: number[][]) =>
        energy(bins, 2200, 2800) - energy(bins, 200, 1200)
      expect(lift(boosted) - lift(flat)).toBeGreaterThan(6)
    } finally {
      page.socket.close()
      await write(request, 'eq/3/g', 2)
      await write(request, 'eq/on', eqOn as boolean)
    }
    await expect.poll(async () => (await streaming(request)).rta).toBe(false)
  })

  test('agents read meters, the analyser and a spectrogram image', async ({
    request,
  }) => {
    const levels = (await (await request.get('/api/mixing/levels')).json()).data
    expect(levels.levels['ch/01']).toEqual(expect.any(Number))
    expect(levels.gainReduction['ch/01'].gate).toBeLessThanOrEqual(0)

    // A read right after the console reconnects waits for its first frame.
    await request.post('/api/mixing/connect', { data: { kind: 'practice' } })
    const again = (await (await request.get('/api/mixing/levels')).json()).data
    expect(again.levels['ch/01']).toEqual(expect.any(Number))

    const gate = (
      await (await request.get('/api/mixing/meters?category=gate')).json()
    ).data
    expect(Object.keys(gate.meters)).toEqual(['channel_dynamics'])
    expect(gate.meters.channel_dynamics[0]).toEqual({
      channel: 'gate/ch/01',
      db: expect.any(Number),
      flag: null,
    })
    expect(
      (await request.get('/api/mixing/meters?category=nope')).status(),
    ).toBe(400)

    const rta = (await (await request.get('/api/mixing/rta')).json()).data
    expect(rta.available).toBe(true)
    expect(rta.bins).toHaveLength(100)
    expect(rta.frequencies[0]).toBe(20)

    const started = await request.post('/api/mixing/rta/recording', {
      data: { intervalMs: 50, source: 'ch/13' },
    })
    expect(started.ok()).toBe(true)
    // What it records: a second or so of samples.
    await new Promise((resolve) => setTimeout(resolve, 1200))
    const stopped = (
      await (await request.delete('/api/mixing/rta/recording')).json()
    ).data
    expect(stopped.sampleCount).toBeGreaterThan(5)
    expect(stopped.frequencies).toHaveLength(100)

    const image = await request.get(
      '/api/mixing/rta/recording/spectrogram?cellWidth=2&cellHeight=2',
    )
    expect(image.headers()['content-type']).toBe('image/png')
    const png = await image.body()
    expect([...png.subarray(1, 4)]).toEqual([0x50, 0x4e, 0x47])
    expect(png.readUInt32BE(16)).toBe(stopped.sampleCount * 2)
    expect(png.readUInt32BE(20)).toBe(200)

    const strips = await request.get(
      '/api/mixing/rta/recording/spectrogram?kind=strips',
    )
    expect(strips.ok()).toBe(true)

    const summary = (
      await (await request.get('/api/mixing/rta/recording/summary')).json()
    ).data.text as string
    expect(summary).toContain('ch/13')
    expect(summary).toContain('average dB per octave')
  })

  test('the analyser stops when its watcher leaves while it is being pointed, and two quick selections make one stream', async ({
    request,
    baseURL,
  }) => {
    // An agent's read in the test before holds the analyser for 10 s.
    await expect
      .poll(async () => (await streaming(request)).rta, { timeout: 15_000 })
      .toBe(false)
    const page = listen(baseURL as string)
    await page.opened
    try {
      // Pointing takes the console a moment (an X Air ~100 ms): leave before it answers.
      page.watch({
        sets: ['rta'],
        rtaSource: 'ch/01',
        ticket: await ticket(request),
      })
      page.watch({ sets: [] })
      // Long past the console's answer, which must not start a stream nobody watches.
      await page.over(600)
      expect((await streaming(request)).rta).toBe(false)
      expect((await page.over(400)).came).toHaveLength(0)

      // Two strips picked one after the other: one stream, of the second.
      page.watch({ sets: ['rta'], rtaSource: 'ch/01' })
      page.watch({ sets: ['rta'], rtaSource: 'ch/02' })
      await expect.poll(() => page.lastRta()?.source).toBe('ch/02')
      // The first one's last frames are through by then.
      await page.over(300)
      const { came, tookMs } = await page.over(1000)
      // A leaked second stream would double it.
      expect(came.length).toBeLessThanOrEqual(mostFrames(tookMs))
      expect(came.every((frame) => frame.payload.source === 'ch/02')).toBe(true)

      // A strip the console doesn't have points nothing.
      page.watch({ sets: ['rta'], rtaSource: 'ch/99' })
      await page.over(400)
      expect(page.lastRta()!.source).not.toBe('ch/99')
    } finally {
      page.socket.close()
    }
    await expect.poll(async () => (await streaming(request)).rta).toBe(false)
  })

  test('levels and the analyser go out 20 frames a second, each as soon as the console sends it', async ({
    request,
    baseURL,
  }) => {
    const page = listen(baseURL as string)
    await page.opened
    try {
      page.watch({
        sets: ['levels', 'rta'],
        rtaSource: 'ch/13',
        ticket: await ticket(request),
      })
      await expect.poll(() => page.lastRta()?.source).toBe('ch/13')
      const { came, tookMs } = await page.over(2000)
      // The console sends every 50 ms; a frame held a whole period behind the one before came every 100 ms.
      for (const type of ['mixing_meters', 'mixing_rta']) {
        const frames = came.filter((frame) => frame.type === type)
        expect(middleGap(frames), type).toBeLessThan(75)
        // They went on to the end, but for a stall of the machine.
        expect(spanMs(frames), type).toBeGreaterThan(tookMs / 2)
        expect(frames.length, type).toBeLessThanOrEqual(mostFrames(tookMs))
      }
    } finally {
      page.socket.close()
    }
  })

  test('a recording takes only a strip of this console, keeps measuring it, and its pictures stay small', async ({
    request,
    baseURL,
  }) => {
    for (const source of ['ch/99', 'dca/1', 5, 'ch/01/../02']) {
      const refused = await request.post('/api/mixing/rta/recording', {
        data: { intervalMs: 50, source },
      })
      expect(refused.status(), String(source)).toBe(400)
    }

    const page = listen(baseURL as string)
    await page.opened
    try {
      // The refused recordings left the analyser free for pages.
      page.watch({
        sets: ['rta'],
        rtaSource: 'ch/02',
        ticket: await ticket(request),
      })
      await expect.poll(() => page.lastRta()?.source).toBe('ch/02')

      const started = await request.post('/api/mixing/rta/recording', {
        data: { intervalMs: 50, source: 'ch/13' },
      })
      expect((await started.json()).data.source).toBe('ch/13')
      // A page picking another strip meanwhile doesn't move the recording's analyser.
      page.watch({ sets: ['rta'], rtaSource: 'ch/03' })
      // Long enough (the analyser's frames: 20 a second) that the biggest cells pass 4 megapixels.
      await new Promise((resolve) => setTimeout(resolve, 7500))
      expect(page.lastRta()!.source).toBe('ch/13')
      const stopped = (
        await (await request.delete('/api/mixing/rta/recording')).json()
      ).data
      // 67 columns × 20 px by 100 bands × 30 px is 4 megapixels.
      expect(stopped.sampleCount).toBeGreaterThan(67)
      const summary = (
        await (await request.get('/api/mixing/rta/recording/summary')).json()
      ).data.text as string
      expect(summary).toContain('Analyser (ch/13)')
      // Once it ends, the page's choice points it.
      await expect.poll(() => page.lastRta()?.source).toBe('ch/03')
    } finally {
      page.socket.close()
    }

    // 70 frames or more × 20 px across, 100 bands × 30 px down: over 4 megapixels.
    const huge = await request.get(
      '/api/mixing/rta/recording/spectrogram?maxColumns=1000&cellWidth=20&cellHeight=30',
    )
    expect(huge.status()).toBe(400)
    expect((await huge.json()).error).toContain('megapixels')
  })

  test('meters need mixing.view', async ({ request, baseURL }) => {
    const res = await request.post('/api/users', {
      data: {
        name: `E2E meters ${Date.now()}`,
        permissions: ['control_room.view'],
      },
    })
    const { data } = await res.json()
    try {
      const refused = await rawRequest(
        baseURL as string,
        '/api/mixing/meters/ticket',
        { method: 'POST', headers: { 'X-User-Auth': data.token } },
      )
      expect(refused.status).toBe(403)
    } finally {
      await request.delete(`/api/users/${data.user.id}`)
    }
  })
})
