import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { PROBLEM_MIX, writeProblemMix } from './helpers/problem-mix'

/**
 * The simulated after of a mix change (CH-327): audio_simulate renders a
 * channel's track as a proposal would make it, in the audio process
 * (`acoustics.render`), and keeps it as a capture audio_analyze measures.
 * - The known-problem multitrack (helpers/problem-mix: a 320 Hz build-up on
 *   the vocal) imported as a recording; a proposal that cuts 320 Hz on the
 *   vocal's channel, simulated on its track, takes the build-up away.
 * - A send in the proposal can't be heard on one channel's track: it is said
 *   in `notSimulated`, not dropped; the console itself is left as it was.
 * - An unknown capture is refused.
 */

test.describe.configure({ mode: 'serial' })

async function tool<T = Record<string, unknown>>(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(200)
  return (await res.json()).data as T
}

interface AnalysedTrack {
  track: number
  name: string
  channel?: number
  bands: { hz: number; db: number | null }[]
  buildups: { hz: number; excessDb: number }[]
}

interface Simulated {
  captureId: string
  channel: number
  from: string
  durationS: number
  applied: string[]
  notSimulated: string[]
}

const bandDb = (track: AnalysedTrack | undefined, hz: number) =>
  track?.bands.find((b) => b.hz === hz)?.db ?? null

test.describe('Mixing: the simulated after of a change', () => {
  let folder = ''
  let recordingId = ''
  let channel = 0

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
    folder = mkdtempSync(join(tmpdir(), 'church-hub-simulate-'))
    writeProblemMix(folder, 'Simulate')
  })

  test.afterAll(async ({ request }) => {
    if (recordingId) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
    await request.post('/api/mixing/disconnect')
    rmSync(folder, { recursive: true, force: true })
  })

  test("a proposal's 320 Hz cut, simulated on the vocal's track, takes the build-up away and says what it can't render", async ({
    request,
  }) => {
    test.setTimeout(120_000)
    const started = await tool<{ recording: { id: string } }>(
      request,
      'recording_import',
      { path: folder, name: 'Simulate mix' },
    )
    recordingId = started.recording.id
    await expect
      .poll(
        async () => {
          const { recordings } = await tool<{
            recordings: { id: string; status: string }[]
          }>(request, 'recording_list', {})
          return recordings.find((r) => r.id === recordingId)?.status
        },
        { timeout: 30_000 },
      )
      .toBe('done')

    const before = await tool<{ tracks: AnalysedTrack[] }>(
      request,
      'audio_analyze',
      { recordingId, tracks: [1], durationS: 12, masking: false },
    )
    const vocal = before.tracks[0]
    expect(vocal?.name).toBe(PROBLEM_MIX.tracks[0])
    expect(vocal?.buildups.map((b) => b.hz)).toContain(PROBLEM_MIX.buildupHz)
    channel = vocal?.channel as number
    expect(channel).toBeGreaterThan(0)

    // The vocal channel with nothing on it but the cut, whatever the practice mixer had there; plus a send.
    const strip = `channel:${channel}`
    const flatBand = (band: number) => [
      { target: strip, param: `eq/${band}/type`, value: 'PEQ' },
      { target: strip, param: `eq/${band}/g`, value: 0 },
    ]
    const cut = [
      { target: strip, param: 'preamp/hpon', value: false },
      { target: strip, param: 'gate/on', value: false },
      { target: strip, param: 'dyn/on', value: false },
      { target: strip, param: 'eq/on', value: true },
      ...flatBand(1),
      { target: strip, param: 'eq/2/type', value: 'PEQ' },
      { target: strip, param: 'eq/2/f', value: 320 },
      { target: strip, param: 'eq/2/g', value: -9 },
      { target: strip, param: 'eq/2/q', value: 1.4 },
      ...flatBand(3),
      ...flatBand(4),
    ]
    const send = { target: `send:${channel}:1`, param: 'level', value: -10 }
    const proposal = await tool<{ id: string }>(request, 'proposal_save', {
      reason: 'Cut 320 Hz on the vocal: it booms',
      evidence: 'build-up at 315 Hz',
      changes: [...cut, send],
    })
    const readEq = () =>
      tool<unknown>(request, 'osc_get_parameter', {
        params: [{ target: strip, param: 'eq/2/g' }],
      })
    const eqBefore = await readEq()

    const simulated = await tool<Simulated>(request, 'audio_simulate', {
      recordingId,
      track: 1,
      proposalId: proposal.id,
      // an imported recording doesn't know where its tracks were taken: before any processing
      point: 'input',
      seconds: 12,
    })
    expect(simulated.channel).toBe(channel)
    expect(simulated.from).toBe('input')
    expect(simulated.durationS).toBeCloseTo(12, 0)
    expect(simulated.applied).toContain('EQ: bell 320 Hz -9.0 dB Q 1.4')
    expect(simulated.notSimulated.join(' ')).toMatch(/send|bus/i)

    const after = await tool<{ tracks: AnalysedTrack[] }>(
      request,
      'audio_analyze',
      { captureId: simulated.captureId, masking: false },
    )
    const rendered = after.tracks[0]
    expect(rendered?.name).toContain('(simulated)')
    expect(rendered?.buildups.map((b) => b.hz)).not.toContain(
      PROBLEM_MIX.buildupHz,
    )
    const was = bandDb(vocal, PROBLEM_MIX.buildupHz) as number
    const now = bandDb(rendered, PROBLEM_MIX.buildupHz) as number
    expect(now).toBeLessThan(was - 5)

    // The simulated after is a capture like any other: its spectrogram draws.
    const picture = await request.post('/api/mixing/tools/audio_spectrogram', {
      data: { captureId: simulated.captureId, track: 1 },
    })
    expect(picture.status(), await picture.text()).toBe(200)

    // Nothing on the console moved.
    expect(await readEq()).toEqual(eqBefore)
  })

  test('an unknown capture, and changes it cannot hear, are refused; the tool is in the API docs', async ({
    request,
  }) => {
    const gone = await request.post('/api/mixing/tools/audio_simulate', {
      data: {
        captureId: 'cap-gone',
        track: 1,
        changes: [{ target: 'channel:1', param: 'eq/2/g', value: -6 }],
      },
    })
    expect(gone.status()).toBe(404)

    const onlySends = await request.post('/api/mixing/tools/audio_simulate', {
      data: {
        recordingId,
        track: 1,
        point: 'input',
        changes: [{ target: `send:${channel}:1`, param: 'level', value: -10 }],
      },
    })
    expect(onlySends.status()).toBe(400)
    expect(await onlySends.text()).toMatch(/send|bus/i)

    const spec = await (await request.get('/api/openapi.json')).json()
    expect(spec.paths['/api/mixing/tools/audio_simulate']?.post).toBeTruthy()
  })
})
