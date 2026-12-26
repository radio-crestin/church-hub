import { globSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { startFakeAudioServer } from './helpers/fake-audio'
import { buildHymnFile, buildMidiFile } from './helpers/midi-file'
import { stopMusic } from './helpers/stop-music'
import { loudnessOf } from './helpers/wav-loudness'

/**
 * MIDI music with synced verses (T-185): a song item of a presentation gets
 * a MIDI file; when the run reaches it the music plays (rendered with the
 * bundled SoundFont, through the music player) and each verse goes up at its
 * time in the music: found in its notes, split evenly, or as synced by tapping
 * along. A hymn's tune plays again for each verse, or just once (T-375).
 */

const MIDI_SECONDS = 6
const VERSES = ['Prima strofă', 'A doua strofă', 'A treia strofă'].map(
  (content, sortOrder) => ({ content, sortOrder, label: `V${sortOrder + 1}` }),
)
/** Three verses, the refrain written once: it is sung after each. */
const HYMN = [
  ['V1', 'Cântăm cu bucurie azi<br>Slăvim pe Domnul nostru azi'],
  ['C1', 'Aleluia, Doamne<br>Aleluia, Doamne'],
  ['V2', 'Cântăm cu bucurie ieri<br>Slăvim pe Domnul nostru ieri'],
  ['V3', 'Cântăm cu bucurie iar<br>Slăvim pe Domnul nostru iar'],
].map(([label, content], sortOrder) => ({ content, sortOrder, label }))
/** The tune of a verse and its refrain, and where the refrain starts. */
const HYMN_SECONDS = 7.8
const REFRAIN_AT = 4
/** Where the test server, run from source, keeps the sound it made. */
const MIDI_CACHE = fileURLToPath(new URL('../../../data/midi', import.meta.url))

let stopFakeAudio: (() => void) | undefined
test.beforeAll(async () => {
  stopFakeAudio = await startFakeAudioServer()
})
test.afterAll(() => stopFakeAudio?.())
// The next spec on this server starts with no music playing.
test.afterEach(({ page }) => stopMusic(page))

async function createMidiPresentation(
  request: APIRequestContext,
  slides = VERSES,
) {
  const title = `E2E MIDI ${Date.now()}`
  const song = await request.post('/api/songs', { data: { title, slides } })
  expect(song.status()).toBe(201)
  const songId: number = (await song.json()).data.id
  const schedule = await request.post('/api/schedules', { data: { title } })
  const id: number = (await schedule.json()).data.id
  const item = await request.post(`/api/schedules/${id}/items`, {
    data: { songId },
  })
  const itemId: number = (await item.json()).data.id
  await request.post(`/api/schedules/${id}/items`, {
    data: { slideType: 'announcement', slideContent: '<p>Bun venit!</p>' },
  })
  return { id, itemId, songId, title }
}

function uploadMidi(
  request: APIRequestContext,
  id: number,
  itemId: number,
  body: Buffer,
) {
  return request.put(
    `/api/schedules/${id}/items/${itemId}/midi?name=intro.mid`,
    {
      headers: { 'Content-Type': 'audio/midi' },
      data: body,
    },
  )
}

/** The step on screen: its position in the presentation, or null. */
async function liveStep(request: APIRequestContext): Promise<number | null> {
  const res = await request.get('/api/presentation/state')
  const data = (await res.json()).data?.temporaryContent?.data
  return data?.scheduleItemIndex ?? null
}

/** Seconds since `start` at which each step first came on screen. */
async function watchSteps(
  request: APIRequestContext,
  untilStep: number,
): Promise<Map<number, number>> {
  const start = Date.now()
  const seen = new Map<number, number>()
  await expect
    .poll(
      async () => {
        const step = await liveStep(request)
        if (step !== null && !seen.has(step)) {
          seen.set(step, (Date.now() - start) / 1000)
        }
        return seen.has(untilStep)
      },
      { timeout: 30_000, intervals: [100] },
    )
    .toBe(true)
  return seen
}

test.describe('Presentation MIDI music', () => {
  test.afterEach(async ({ request }) => {
    await request.post('/api/schedules/automation/stop')
    await request.post('/api/presentation/clear-temporary')
  })

  test('the run plays the MIDI and its verses follow the music', async ({
    request,
  }) => {
    const { id, itemId } = await createMidiPresentation(request)

    expect(
      (await uploadMidi(request, id, itemId, Buffer.from('nope'))).status(),
    ).toBe(400)
    const upload = await uploadMidi(
      request,
      id,
      itemId,
      buildMidiFile(MIDI_SECONDS, { bass: true }),
    )
    expect(upload.ok()).toBeTruthy()
    const midi = (await upload.json()).data
    expect(midi).toMatchObject({
      fileName: 'intro.mid',
      durationSeconds: MIDI_SECONDS,
      repeatsVerses: false,
      verseTimes: null,
    })

    // Autoplay is off: the MIDI item still runs by itself, split evenly
    // (2 s a verse), then the run puts the next item up and ends.
    const run = await request.post(`/api/schedules/${id}/run`)
    expect(run.ok()).toBeTruthy()
    expect((await run.json()).data).toMatchObject({
      running: true,
      stepIndex: 0,
    })

    const seen = await watchSteps(request, 3)
    expect(seen.get(1)).toBeGreaterThan(1.2)
    expect(seen.get(1)).toBeLessThan(3)
    expect(seen.get(2)).toBeGreaterThan(3.2)
    expect(seen.get(2)).toBeLessThan(5)
    expect(seen.get(3)).toBeGreaterThan(5.2)
    await expect
      .poll(
        async () =>
          (await (await request.get('/api/schedules/automation')).json()).data
            .running,
      )
      .toBe(false)

    // Synced times: the third verse comes at 1.5 s.
    const bad = await request.put(
      `/api/schedules/${id}/items/${itemId}/midi/verse-times`,
      {
        data: { verseTimes: [0, 3, 1] },
      },
    )
    expect(bad.status()).toBe(400)
    const synced = await request.put(
      `/api/schedules/${id}/items/${itemId}/midi/verse-times`,
      {
        data: { verseTimes: [0, 0.8, 1.5] },
      },
    )
    expect((await synced.json()).data.verseTimes).toEqual([0, 0.8, 1.5])
    await request.post(`/api/schedules/${id}/run`)
    const syncedSeen = await watchSteps(request, 2)
    expect(syncedSeen.get(2)).toBeLessThan(2.8)

    // Removing the file stops its music and the item is a plain song again.
    const removed = await request.delete(
      `/api/schedules/${id}/items/${itemId}/midi`,
    )
    expect(removed.ok()).toBeTruthy()
    const items = (await (await request.get(`/api/schedules/${id}`)).json())
      .data.items
    expect(items[0].midi).toBeNull()
    await request.delete(`/api/schedules/${id}`)
  })

  test('a tune plays again until the last slide, softly, or just once', async ({
    request,
  }) => {
    // Three verses with their refrain, in real time, then one.
    test.setTimeout(90_000)
    const { id, itemId } = await createMidiPresentation(request, HYMN)
    const url = `/api/schedules/${id}/items/${itemId}/midi`
    const put = async (action: string, data: unknown) => {
      const answer = await request.put(`${url}/${action}`, { data })
      expect(answer.ok(), `${action}: ${answer.status()}`).toBeTruthy()
      return (await answer.json()).data
    }
    const upload = await uploadMidi(
      request,
      id,
      itemId,
      buildHymnFile([8, 8, 6, 6], 2, `Hymn ${Date.now()}`),
    )
    const midi: {
      hash: string
      parts: { at: number; from: number; to: number }[]
      durationSeconds: number
      verseTimes: number[]
    } = (await upload.json()).data

    await test.step('every verse has its refrain, after a breath', async () => {
      expect(midi).toMatchObject({ repeatsVerses: true, timesSource: 'found' })
      expect(midi.parts).toHaveLength(3)
      for (const [i, part] of midi.parts.entries()) {
        expect(part).toMatchObject({ from: 0, to: HYMN_SECONDS })
        const [verse, refrain] = midi.verseTimes.slice(i * 2)
        expect(refrain - part.at).toBeCloseTo(REFRAIN_AT, 1)
        if (i === 0) continue
        const breath = part.at - midi.parts[i - 1].at - HYMN_SECONDS
        expect(breath).toBeGreaterThan(0.5)
        expect(breath).toBeLessThan(1.3)
        // The verse is up to be read before it is sung.
        expect(part.at - verse).toBeGreaterThan(0.4)
        expect(part.at - verse).toBeLessThanOrEqual(breath + 0.01)
      }
    })

    const sounds = () => globSync(join(MIDI_CACHE, `${midi.hash}-*.wav`))
    await test.step('the last chord fades and the next verse starts softly', async () => {
      await expect.poll(sounds, { timeout: 20_000 }).toHaveLength(1)
      const loudness = loudnessOf(sounds()[0])
      const { at } = midi.parts[1]
      const chordEnd = HYMN_SECONDS
      const steps = Array.from(
        { length: Math.floor((at - chordEnd) / 0.1) },
        (_, i) => loudness(chordEnd + i * 0.1, chordEnd + (i + 1) * 0.1),
      )
      // Quieter and quieter, never cut, until next to nothing is left.
      for (const [i, step] of steps.entries()) {
        const before = steps[i - 1] ?? loudness(chordEnd - 0.1, chordEnd)
        expect(step).toBeLessThan(before)
        expect(before - step).toBeLessThan(20)
      }
      const music = loudness(0, HYMN_SECONDS - 1.2)
      expect(music - loudness(at - 0.1, at)).toBeGreaterThan(30)
      expect(loudness(0, 0.15) - loudness(at, at + 0.15)).toBeGreaterThan(4)
      expect(loudness(at + 1, at + 6)).toBeCloseTo(loudness(1, 6), 0)
    })

    await test.step('each way keeps the times set for it', async () => {
      const once = await put('repeat-verses', { repeat: false })
      expect(once).toMatchObject({ repeatsVerses: false, timesSource: 'found' })
      expect(once.durationSeconds).toBeCloseTo(HYMN_SECONDS, 1)
      // The file has music for one verse and its refrain: no other goes up.
      const over = once.durationSeconds
      expect(once.verseTimes).toEqual([
        0,
        midi.verseTimes[1],
        ...[over, over, over, over],
      ])
      const byEar = [0, 1, 2, 3, 4, 5]
      await put('verse-times', { verseTimes: byEar })
      const repeated = await put('repeat-verses', { repeat: true })
      expect(repeated).toEqual(midi)
      const corrected = midi.verseTimes.map((time) => time + 0.1)
      await put('verse-times', { verseTimes: corrected })
      expect(await put('repeat-verses', { repeat: false })).toMatchObject({
        verseTimes: byEar,
        timesSource: 'ear',
      })
      expect(await put('repeat-verses', { repeat: true })).toMatchObject({
        verseTimes: corrected,
        timesSource: 'ear',
      })
      expect(await put('verse-times', { verseTimes: null })).toEqual(midi)
      await put('repeat-verses', { repeat: false })
      expect(await put('verse-times', { verseTimes: null })).toEqual(once)
      await put('repeat-verses', { repeat: true })
    })

    await test.step('the run shows every slide on time, also when switched meanwhile', async () => {
      await request.post(`/api/schedules/${id}/run`)
      const first = await watchSteps(request, 1)
      expect(first.get(1)).toBeLessThan(REFRAIN_AT + 1.5)
      // What plays goes on as it started.
      await put('repeat-verses', { repeat: false })
      const seen = await watchSteps(request, 6)
      expect([...seen.keys()]).toEqual([1, 2, 3, 4, 5, 6])
      for (const [slide, time] of midi.verseTimes.entries()) {
        if (slide < 2) continue
        const since = time - midi.verseTimes[1]
        expect(Math.abs((seen.get(slide) as number) - since)).toBeLessThan(1.5)
      }
    })

    await test.step('played once, its verse and refrain go up in time, then it is over', async () => {
      await request.post(`/api/schedules/${id}/run`)
      const seen = await watchSteps(request, 6)
      expect([...seen.keys()]).toEqual([0, 1, 6])
      expect(Math.abs((seen.get(1) as number) - REFRAIN_AT)).toBeLessThan(1.5)
      expect(seen.get(6)).toBeGreaterThan(HYMN_SECONDS - 1.5)
      expect(seen.get(6)).toBeLessThan(HYMN_SECONDS + 3)
    })
    for (const sound of sounds()) rmSync(sound)
    await request.delete(`/api/schedules/${id}`)
  })
})
