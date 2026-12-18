import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

/**
 * The stage-inputs playbook on the practice mixer (CH-291), through the
 * tools' REST twins: a kit with a snare and an overhead, a guitar amp with a
 * close and a room mic, a bass on a DI and a singer; then the steps the
 * playbook walks: list the console's inputs by name, look channels up for
 * starting points, polarity and time between mics, the DI against its mic,
 * and write what was set back into a mic's notes.
 *
 * The default `request` fixture is the super admin (auth.setup.ts).
 */

interface InputRow {
  channel: number
  label: string
  name?: string
  input?: number
  gainDb?: number
  phantom?: boolean
  linked?: string[]
}

interface ChannelReport {
  channel: number
  mics: { id: string; name: string }[]
  sources: { id: string; name: string }[]
  start?: { kind: string; hpfHz: number[]; watch: string; micAdvice: string[] }
  live?: InputRow
}

interface Report {
  channels: ChannelReport[]
  micPairs: {
    a: string
    b: string
    arrivalDifferenceMs?: number
    facingDeg?: number
    check: string
  }[]
  diPairs: { mic: string; di: string; check: string }[]
  feedback: unknown[]
  feedbackCheck: string[]
  warnings: string[]
}

interface Saved {
  id: string
  notes?: string
  notesLog?: { date: string; text: string; by: string }[]
  inputConflicts?: string[]
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  input: object,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data: input })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

const at = (x: number, y: number, z: number) => ({ x, y, z })

test.describe('Mixing: stage inputs on the practice mixer', () => {
  test.describe.configure({ mode: 'serial' })

  const ids: Record<string, string> = {}
  const micIds: string[] = []
  const sourceIds: string[] = []

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect((await res.json()).data.state).toBe('connected')

    const source = async (key: string, input: object) => {
      const saved = await tool<Saved>(request, 'room_set_source', input)
      ids[key] = saved.id
      sourceIds.push(saved.id)
    }
    await source('kit', {
      name: 'Kit',
      kind: 'drum-kit',
      position: at(4, 11, 0.7),
      aimDeg: 180,
      footprint: { width: 1.8, depth: 1.5 },
    })
    await source('snare', {
      name: 'Snare',
      kind: 'drum',
      partOfId: ids.kit,
      position: at(3.7, 10.6, 0.65),
    })
    await source('gtr', {
      name: 'Gtr amp',
      kind: 'guitar-amp',
      position: at(1.8, 11.4, 0.4),
      aimDeg: 180,
    })
    await source('bass', {
      name: 'Bass',
      kind: 'bass-amp',
      position: at(6.3, 11.4, 0.5),
      inputs: [{ channel: 8 }],
    })
    await source('singer', {
      name: 'Singer',
      kind: 'vocalist',
      position: at(4, 10.2, 1.6),
      aimDeg: 180,
    })

    const mic = async (key: string, input: object) => {
      const saved = await tool<Saved>(request, 'room_set_mic', input)
      ids[key] = saved.id
      micIds.push(saved.id)
    }
    await mic('snareTop', {
      name: 'Snare top',
      model: 'SM57',
      micType: 'dynamic',
      pattern: 'cardioid',
      sourceId: ids.snare,
      position: at(3.7, 10.45, 0.75),
      aimDeg: 0,
      tiltDeg: -45,
      input: { channel: 2 },
    })
    await mic('ohL', {
      name: 'OH L',
      model: 'C414',
      micType: 'condenser',
      pattern: 'cardioid',
      sourceId: ids.kit,
      position: at(3.4, 10.7, 1.9),
      tiltDeg: -90,
      input: { channel: 6 },
    })
    await mic('gtrClose', {
      name: 'Gtr close',
      model: 'e609',
      micType: 'dynamic',
      pattern: 'supercardioid',
      sourceId: ids.gtr,
      position: at(1.8, 11.2, 0.4),
      aimDeg: 0,
      input: { channel: 9 },
    })
    await mic('gtrRoom', {
      name: 'Gtr room',
      model: 'KM184',
      micType: 'condenser',
      pattern: 'cardioid',
      sourceId: ids.gtr,
      position: at(1.8, 10.3, 1.2),
      aimDeg: 0,
      tiltDeg: -30,
      input: { channel: 10 },
    })
    await mic('vocal', {
      name: 'Vocal',
      model: 'SM58',
      micType: 'dynamic',
      pattern: 'cardioid',
      sourceId: ids.singer,
      position: at(4, 10, 1.55),
      aimDeg: 0,
      input: { channel: 13 },
    })
  })

  test.afterAll(async ({ request }) => {
    for (const micId of micIds)
      await request.post('/api/mixing/tools/room_remove_mic', {
        data: { micId },
      })
    for (const sourceId of sourceIds.reverse())
      await request.post('/api/mixing/tools/room_remove_source', {
        data: { sourceId },
      })
    await request.post('/api/mixing/disconnect')
  })

  test('room_list_inputs reads the channels live and names what is on each', async ({
    request,
  }) => {
    const list = await tool<{
      live: boolean
      console: string
      inputs: InputRow[]
      conflicts: string[]
    }>(request, 'room_list_inputs', {})
    expect(list.live).toBe(true)
    expect(list.console).toBe('practice')
    expect(list.inputs).toHaveLength(32)

    const row = (channel: number) =>
      list.inputs.find((i) => i.channel === channel)
    expect(row(2)?.label).toMatch(/^Ch 2\b/)
    expect(row(2)?.linked).toContain('mic "Snare top" (SM57) on Snare')
    expect(row(6)?.linked).toContain('mic "OH L" (C414) on Kit')
    expect(row(8)?.linked).toContain('Bass (DI)')
    expect(row(9)?.linked).toContain('mic "Gtr close" (e609) on Gtr amp')
    expect(row(10)?.linked).toContain('mic "Gtr room" (KM184) on Gtr amp')
    expect(row(13)?.linked).toContain('mic "Vocal" (SM58) on Singer')
    expect(
      list.conflicts.filter((c) => /Snare top|OH L|Gtr|Bass|Vocal/.test(c)),
    ).toEqual([])
  })

  test('room_find_input gives each channel its starting point, live input and pairs', async ({
    request,
  }) => {
    const find = (channel: number) =>
      tool<Report>(request, 'room_find_input', { channel })

    const snare = await find(2)
    const ch2 = snare.channels.find((c) => c.channel === 2)
    expect(ch2?.mics.map((m) => m.id)).toEqual([ids.snareTop])
    expect(ch2?.start?.kind).toBe('drum')
    expect(ch2?.start?.hpfHz.length).toBeGreaterThan(0)
    expect(ch2?.live?.channel).toBe(2)
    // The snare's kit comes along: its overhead is checked against the snare mic.
    expect(snare.channels.map((c) => c.channel)).toContain(6)
    const overhead = snare.micPairs.find(
      (p) => p.a === ids.snareTop && p.b === ids.ohL,
    )
    expect(overhead?.arrivalDifferenceMs).toBeGreaterThan(0)
    expect(overhead?.check).toContain('flip the polarity of')

    const guitar = await find(9)
    expect(guitar.channels.map((c) => c.channel).sort((a, b) => a - b)).toEqual(
      [9, 10],
    )
    expect(guitar.channels[0]?.start?.kind).toBe('guitar-amp')
    const pair = guitar.micPairs.find(
      (p) => p.a === ids.gtrClose && p.b === ids.gtrRoom,
    )
    expect(pair?.arrivalDifferenceMs).toBeGreaterThan(0)
    expect(pair?.check).toContain('delay Gtr close')
    expect(guitar.diPairs).toEqual([])

    const bass = await find(8)
    const ch8 = bass.channels.find((c) => c.channel === 8)
    expect(ch8?.mics).toEqual([])
    expect(ch8?.sources.map((s) => s.id)).toEqual([ids.bass])
    expect(ch8?.start?.kind).toBe('bass-amp')

    const vocal = await find(13)
    const ch13 = vocal.channels.find((c) => c.channel === 13)
    expect(ch13?.start?.kind).toBe('vocalist')
    expect(ch13?.start?.watch.length).toBeGreaterThan(0)
    expect(vocal.feedback).toEqual([])
    expect(vocal.feedbackCheck.length).toBeGreaterThan(0)
  })

  test('a DI and a close mic on one source are paired, and a second thing on a channel is flagged', async ({
    request,
  }) => {
    const bassMic = await tool<Saved>(request, 'room_set_mic', {
      name: 'Bass cab',
      micType: 'dynamic',
      sourceId: ids.bass,
      position: at(6.3, 11.2, 0.5),
      input: { channel: 8 },
    })
    micIds.push(bassMic.id)
    expect(bassMic.inputConflicts?.join('\n')).toMatch(
      /mic "Bass cab" and source "Bass" \(DI\) are both on Ch 8/,
    )

    const bass = await tool<Report>(request, 'room_find_input', {
      sourceId: ids.bass,
    })
    const di = bass.diPairs.find((d) => d.mic === bassMic.id)
    expect(di?.di).toBe('Ch 8')
    expect(di?.check).toContain('delay the DI (Ch 8)')

    await tool(request, 'room_set_mic', {
      id: bassMic.id,
      input: { channel: 11 },
    })
    const after = await tool<Report>(request, 'room_find_input', {
      sourceId: ids.bass,
    })
    expect(after.warnings.join('\n')).not.toMatch(/both on Ch 8/)
  })

  test('room_set_mic appendNote writes what was set into the mic, dated', async ({
    request,
  }) => {
    const saved = await tool<Saved>(request, 'room_set_mic', {
      id: ids.snareTop,
      appendNote: 'gain 32 dB, HPF 90 Hz, polarity normal',
    })
    expect(saved.notes).toMatch(
      /^\d{4}-\d{2}-\d{2}: gain 32 dB, HPF 90 Hz, polarity normal$/,
    )
    expect(saved.notesLog?.at(-1)?.text).toBe(
      'gain 32 dB, HPF 90 Hz, polarity normal',
    )

    const again = await tool<Saved>(request, 'room_set_mic', {
      id: ids.snareTop,
      appendNote: 'delayed 0.4 ms to line up with OH L',
    })
    expect(again.notes?.split('\n')).toHaveLength(2)
    expect(again.notesLog).toHaveLength(2)
  })
})
