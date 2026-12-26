import {
  existsSync,
  mkdtempSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  connectFreshPracticeMixer,
  resetPracticeMixer,
} from './helpers/practice-mixer'

/**
 * Importing a folder of stems as a recording (CH-292): recording_import_browse
 * lists the folder, recording_import_scan plans its tracks (a stereo stem as L
 * and R) and channels, and recording_import writes them in the background
 * until recording_list shows the recording done. The test server runs on this
 * machine, so the stems are written to a temp folder here. Every file is at
 * 48 kHz, so no FFmpeg is needed: the mono stem is used where it is, the
 * stereo one is split into two 24-bit WAVs.
 */

test.describe.configure({ mode: 'serial' })

/** A 16-bit PCM WAV of `frames` frames, each channel a constant level. */
function wav(file: string, levels: number[], frames: number): void {
  const channels = levels.length
  const data = frames * channels * 2
  const b = Buffer.alloc(44 + data)
  b.write('RIFF', 0)
  b.writeUInt32LE(36 + data, 4)
  b.write('WAVE', 8)
  b.write('fmt ', 12)
  b.writeUInt32LE(16, 16)
  b.writeUInt16LE(1, 20)
  b.writeUInt16LE(channels, 22)
  b.writeUInt32LE(48_000, 24)
  b.writeUInt32LE(48_000 * channels * 2, 28)
  b.writeUInt16LE(channels * 2, 32)
  b.writeUInt16LE(16, 34)
  b.write('data', 36)
  b.writeUInt32LE(data, 40)
  for (let n = 0; n < frames; n++) {
    levels.forEach((level, c) => {
      b.writeInt16LE(Math.round(level * 32767), 44 + (n * channels + c) * 2)
    })
  }
  writeFileSync(file, b)
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: Record<string, unknown>,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), await res.text()).toBe(200)
  return (await res.json()).data as T
}

interface ImportedRecording {
  id: string
  name: string
  status: string
  error: string | null
  tracks: { index: number; channel: number; name: string; file: string }[]
  imported: { format: string; inPlace: number; progress: number } | null
}

test.describe('Mixing: importing a folder of stems as a recording', () => {
  let folder = ''
  let recordingId = ''

  test.beforeAll(async ({ request }) => {
    // With a mixer connected, its channel names decide where the tracks go.
    await resetPracticeMixer(request)
    folder = mkdtempSync(join(tmpdir(), 'church-hub-import-'))
    wav(join(folder, 'Sunday - 01 Kick.wav'), [0.5], 24_000)
    wav(join(folder, 'Sunday - 02 Snare.wav'), [0.25], 24_000)
    wav(join(folder, 'Sunday - 03 Keys.wav'), [0.2, -0.2], 24_000)
  })

  test.afterAll(async ({ request }) => {
    if (recordingId) {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId },
      })
    }
    rmSync(folder, { recursive: true, force: true })
  })

  test('browse lists the stems', async ({ request }) => {
    const listing = await tool<{
      path: string
      audioFiles: number
      entries: { name: string; kind: string }[]
    }>(request, 'recording_import_browse', { path: folder })
    expect(listing.path).toBe(folder)
    expect(listing.audioFiles).toBe(3)
    expect(listing.entries.map((e) => e.kind)).toEqual([
      'audio',
      'audio',
      'audio',
    ])
  })

  test('scan plans a track per mono stem and two for the stereo one', async ({
    request,
  }) => {
    const plan = await tool<{
      format: string
      sampleRate: number
      durationMs: number
      tracks: {
        key: string
        name: string
        inPlace: string | null
        channel: number | null
        include: boolean
      }[]
    }>(request, 'recording_import_scan', { path: folder })
    expect(plan.format).toBe('stems')
    expect(plan.sampleRate).toBe(48_000)
    expect(plan.durationMs).toBe(500)
    expect(plan.tracks.map((t) => [t.key, t.name])).toEqual([
      ['1', 'Kick'],
      ['2', 'Snare'],
      ['3L', 'Keys L'],
      ['3R', 'Keys R'],
    ])
    expect(plan.tracks[0]?.inPlace).toBe(join(folder, 'Sunday - 01 Kick.wav'))
    expect(plan.tracks[2]?.inPlace).toBeNull()
    for (const track of plan.tracks) {
      expect(track.include).toBe(true)
      expect(track.channel).not.toBeNull()
    }
  })

  test('a path that is not there is refused', async ({ request }) => {
    const res = await request.post('/api/mixing/tools/recording_import_scan', {
      data: { path: join(folder, 'missing') },
    })
    expect(res.status()).toBe(400)
  })

  test('import writes the tracks, then the recording is done', async ({
    request,
  }) => {
    const started = await tool<{
      status: string
      recording: ImportedRecording
    }>(request, 'recording_import', {
      path: folder,
      name: 'Imported stems',
      tracks: [{ key: '2', channel: 10 }],
    })
    expect(started.status).toBe('importing')
    expect(started.recording.status).toBe('importing')
    recordingId = started.recording.id

    let done: ImportedRecording | undefined
    await expect
      .poll(
        async () => {
          const { recordings } = await tool<{
            recordings: ImportedRecording[]
          }>(request, 'recording_list', {})
          done = recordings.find((r) => r.id === recordingId)
          return done?.status
        },
        { timeout: 30_000 },
      )
      .toBe('done')
    expect(done?.error).toBeNull()
    expect(done?.name).toBe('Imported stems')
    expect(done?.imported).toMatchObject({
      format: 'stems',
      inPlace: 2,
      progress: 1,
    })
    expect(done?.tracks.map((t) => [t.name, t.channel])).toEqual([
      ['Kick', 1],
      ['Snare', 10],
      ['Keys L', 3],
      ['Keys R', 4],
    ])
    // The mono stems are used where they are; the stereo one is split into the recording's folder.
    expect(done?.tracks[0]?.file).toBe(join(folder, 'Sunday - 01 Kick.wav'))
    expect(done?.tracks[2]?.file).toBe('tracks/03 Keys L.wav')
  })

  test('deleting a recording while it imports stops the import, and nothing comes back', async ({
    request,
  }) => {
    // A long stereo stem: split into the recording's folder, block by block.
    const long = mkdtempSync(join(tmpdir(), 'church-hub-import-long-'))
    try {
      const frames = 48_000 * 60 * 30
      const header = Buffer.alloc(44)
      header.write('RIFF', 0)
      header.writeUInt32LE(36 + frames * 4, 4)
      header.write('WAVE', 8)
      header.write('fmt ', 12)
      header.writeUInt32LE(16, 16)
      header.writeUInt16LE(1, 20)
      header.writeUInt16LE(2, 22)
      header.writeUInt32LE(48_000, 24)
      header.writeUInt32LE(48_000 * 4, 28)
      header.writeUInt16LE(4, 32)
      header.writeUInt16LE(16, 34)
      header.write('data', 36)
      header.writeUInt32LE(frames * 4, 40)
      const file = join(long, 'Long - 01 Keys.wav')
      writeFileSync(file, header)
      truncateSync(file, 44 + frames * 4)

      const started = await tool<{ recording: ImportedRecording }>(
        request,
        'recording_import',
        { path: long, name: 'Deleted while importing' },
      )
      const id = started.recording.id
      const { dir } = await tool<{ dir: string }>(request, 'recording_files', {
        recordingId: id,
      })
      expect(started.recording.status).toBe('importing')
      await tool(request, 'recording_delete', { recordingId: id })
      expect(existsSync(dir)).toBe(false)
      // Asked again later: the folder and the row stay gone.
      await new Promise((r) => setTimeout(r, 1500))
      expect(existsSync(dir)).toBe(false)
      const { recordings } = await tool<{ recordings: ImportedRecording[] }>(
        request,
        'recording_list',
        {},
      )
      expect(recordings.some((r) => r.id === id)).toBe(false)
    } finally {
      rmSync(long, { recursive: true, force: true })
    }
  })

  test('a channel the console does not have is refused', async ({
    request,
  }) => {
    const res = await request.post('/api/mixing/tools/recording_import', {
      data: { path: folder, tracks: [{ key: '1', channel: 99 }] },
    })
    expect(res.status()).toBe(400)
  })

  test('with a mixer connected, a track goes to the channel with its name', async ({
    request,
  }) => {
    expect((await connectFreshPracticeMixer(request)).ok()).toBe(true)
    try {
      const plan = await tool<{
        tracks: { name: string; channel: number; reason: { key: string } }[]
      }>(request, 'recording_import_scan', { path: folder })
      // The practice band has its keys on channels 11 and 12.
      expect(
        plan.tracks.slice(2).map((t) => [t.name, t.channel, t.reason.key]),
      ).toEqual([
        ['Keys L', 11, 'import.channelNamed'],
        ['Keys R', 12, 'import.rightSide'],
      ])
    } finally {
      await resetPracticeMixer(request)
    }
  })
})
