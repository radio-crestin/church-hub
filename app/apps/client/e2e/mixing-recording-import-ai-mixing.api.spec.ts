import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import {
  AI_MIXING_RECORDINGS,
  folderPrint,
  makeAiMixingRecording,
  removeAiMixingRecordings,
  tone,
} from './helpers/ai-mixing-recordings'
import { startFakeObsSync } from './helpers/fake-obs-sync'
import { createUser, loginToken } from './helpers/mixing-user'
import { withDatabase } from './helpers/plain-secrets'
import { rawRequest } from './helpers/raw-request'
import { TEST_DB_PATH } from '../playwright.config'

/**
 * Bringing AI Mixing's recordings into Mixing › Recordings (CH-383): found on
 * this computer or in a folder copied from another one, each comes as it was
 * (name, date, tracks and channels, notes at their moments, the same samples)
 * and never twice; one cut short or missing a file comes with what it has;
 * an import can be cancelled, and waits while a recording runs or a service
 * is live; and AI Mixing's own files are only read.
 */

test.describe.configure({ mode: 'serial' })

type Said = { key: string; params?: Record<string, unknown> }

interface Scan {
  recordings: {
    id: string
    name: string
    createdAt: string
    durationMs: number
    tracks: number
    notes: number
    bytes: number
    state: string
    missing: Said[]
    interrupted: boolean
  }[]
  freeBytes: number
  hold: Said | null
}

interface Recording {
  id: string
  name: string
  status: string
  createdAt: string
  durationMs: number
  device: { name: string; kind: string | null }
  audioInterface: string
  tracks: { index: number; channel: number; name: string; input: string }[]
  notes: {
    id: string
    text: string
    track: number | null
    atMs: number | null
    by: string
    pausedForMs: number | null
  }[]
  channelNames: Record<string, string>
  imported: { format: string; progress: number; missing?: Said[] } | null
  error: Said | null
}

interface List {
  recordings: Recording[]
  aiMixingImport: {
    recordings: number
    done: number
    waiting: Said | null
  } | null
}

async function tool<T>(
  request: APIRequestContext,
  name: string,
  data: object = {},
  status = 200,
): Promise<T> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  expect(res.status(), `${name}: ${await res.text()}`).toBe(status)
  const body = await res.json()
  return (status === 200 ? body.data : body) as T
}

const scan = (request: APIRequestContext, folder?: string) =>
  tool<Scan>(request, 'recording_import_ai_mixing_scan', { folder })

const bring = (request: APIRequestContext, ids: string[] | 'all', more = {}) =>
  tool<{ recordings: Recording[]; alreadyHere: string[] }>(
    request,
    'recording_import_ai_mixing',
    { ids, ...more },
  )

const list = (request: APIRequestContext) =>
  tool<List>(request, 'recording_list')

const recording = async (request: APIRequestContext, id: string) =>
  (await list(request)).recordings.find((r) => r.id === id)

async function importOver(request: APIRequestContext) {
  await expect
    .poll(async () => (await list(request)).aiMixingImport, { timeout: 30_000 })
    .toBeNull()
}

/** A track's samples as Church Hub keeps them, by track number. */
async function samples(request: APIRequestContext, recordingId: string) {
  const { tracks } = await tool<{ tracks: { index: number; file: string }[] }>(
    request,
    'recording_files',
    { recordingId },
  )
  return new Map(
    tracks.map(({ index, file }) => {
      const wav = readFileSync(file)
      const at = wav.indexOf('data', 12, 'ascii')
      const data = wav.subarray(at + 8)
      expect(wav.readUInt32LE(at + 4), 'its header').toBe(data.length)
      return [index, data] as const
    }),
  )
}

const SUNDAY = '2026-10-18T07-30-00_x32'
const REHEARSAL = '2026-10-16T17-05-10_x32'
const kick = { index: 1, name: 'Kick', channel: 1, data: tone(60, 2) }
const vocal = { index: 9, name: 'Lead Vox', channel: 13, data: tone(440, 2) }
/** Long enough that the import is still at it when the next call comes. */
const long = { ...kick, data: Buffer.alloc(0), silence: 900_000_000 }

const sunday = () =>
  makeAiMixingRecording(AI_MIXING_RECORDINGS, {
    id: SUNDAY,
    name: 'Sunday morning',
    createdAt: '2026-10-18T07:30:00.000Z',
    tracks: [kick, vocal],
    notes: [
      {
        id: 'n-00000001',
        text: 'The kick is boomy',
        track: 1,
        atMs: 1250,
        by: 'user',
        createdAt: '2026-10-18T08:00:00.000Z',
        updatedAt: '2026-10-18T08:05:00.000Z',
      },
      {
        id: 'n-00000002',
        text: 'Paused',
        atMs: 1500,
        by: 'auto',
        pausedForMs: 90_000,
        createdAt: '2026-10-18T08:01:00.000Z',
      },
      {
        id: 'n-00000003',
        text: 'A good service',
        by: 'agent',
        createdAt: '2026-10-18T10:00:00.000Z',
      },
    ],
  })

async function forget(request: APIRequestContext) {
  await tool(request, 'recording_import_ai_mixing_cancel')
  for (const { id, imported } of (await list(request)).recordings) {
    if (imported?.format !== 'aiMixing') continue
    await tool(request, 'recording_delete', { recordingId: id })
  }
  removeAiMixingRecordings()
}

test.describe("Mixing: bringing AI Mixing's recordings", () => {
  test.beforeEach(({ request }) => forget(request))
  test.afterAll(({ request }) => forget(request))

  test("lists this computer's, and brings one as it was", async ({
    request,
  }) => {
    expect(await scan(request)).toMatchObject({ recordings: [], hold: null })
    sunday()
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: REHEARSAL,
      name: 'Friday rehearsal',
      createdAt: '2026-10-16T17:05:10.000Z',
      tracks: [vocal],
    })
    const before = folderPrint(AI_MIXING_RECORDINGS)

    const found = await scan(request)
    expect(found.freeBytes).toBeGreaterThan(0)
    expect(found.recordings).toEqual([
      {
        id: SUNDAY,
        name: 'Sunday morning',
        createdAt: '2026-10-18T07:30:00.000Z',
        durationMs: 2000,
        tracks: 2,
        notes: 3,
        bytes: kick.data.length + vocal.data.length,
        state: 'new',
        missing: [],
        interrupted: false,
      },
      expect.objectContaining({ id: REHEARSAL, tracks: 1, state: 'new' }),
    ])

    const { recordings } = await bring(request, [SUNDAY])
    expect(recordings.map((r) => r.status)).toEqual(['importing'])
    await importOver(request)
    const brought = await recording(request, SUNDAY)
    expect(brought).toMatchObject({
      name: 'Sunday morning',
      status: 'done',
      createdAt: '2026-10-18T07:30:00.000Z',
      startedAt: '2026-10-18T07:30:00.000Z',
      durationMs: 2000,
      sampleRate: 48_000,
      bitDepth: 24,
      device: { name: 'Main desk', kind: 'x32' },
      audioInterface: 'X-USB',
      channelNames: { 1: 'Kick', 13: 'Lead Vox' },
      imported: { format: 'aiMixing', progress: 1, missing: [] },
      error: null,
    })
    expect(brought?.tracks).toMatchObject([
      { index: 1, channel: 1, name: 'Kick', input: 'Ch 1' },
      { index: 9, channel: 13, name: 'Lead Vox', input: 'Ch 9' },
    ])
    const notes = brought?.notes.map((n) => [n.text, n.track, n.atMs, n.by])
    expect(notes).toHaveLength(3)
    expect(notes).toEqual(
      expect.arrayContaining([
        ['The kick is boomy', 1, 1250, 'user'],
        ['Paused', null, 1500, 'auto'],
        ['A good service', null, null, 'agent'],
      ]),
    )
    expect(brought?.notes.find((n) => n.by === 'auto')?.pausedForMs).toBe(
      90_000,
    )
    const sound = await samples(request, SUNDAY)
    expect(sound.get(1)?.equals(kick.data)).toBe(true)
    expect(sound.get(9)?.equals(vocal.data)).toBe(true)
    expect(folderPrint(AI_MIXING_RECORDINGS)).toEqual(before)
  })

  test('is analysed and exported like one made here, with AI Mixing gone', async ({
    request,
  }) => {
    sunday()
    await bring(request, 'all')
    await importOver(request)
    removeAiMixingRecordings()

    const analysis = await tool<{ tracks: { index: number }[] }>(
      request,
      'recording_analyze',
      { recordingId: SUNDAY },
    )
    expect(analysis.tracks.map((t) => t.index)).toEqual([1, 9])
    const folder = mkdtempSync(join(tmpdir(), 'church-hub-export-'))
    try {
      const { files } = await tool<{ files: string[] }>(
        request,
        'recording_export_stems',
        { recordingId: SUNDAY, folder },
      )
      expect(files).toHaveLength(2)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  test('never brings one twice, and brings again one that was cut short', async ({
    request,
  }) => {
    sunday()
    await bring(request, 'all')
    // Asked again, while it comes and after.
    expect(await bring(request, 'all')).toMatchObject({
      recordings: [],
      alreadyHere: [SUNDAY],
    })
    await importOver(request)
    expect((await scan(request)).recordings[0]?.state).toBe('here')
    expect(await bring(request, [SUNDAY])).toMatchObject({
      recordings: [],
      alreadyHere: [SUNDAY],
    })

    // Church Hub stopped in the middle of it.
    withDatabase(TEST_DB_PATH, (db) => {
      db.prepare(
        `UPDATE mixing_recordings SET status = 'interrupted',
         imported = json_set(imported, '$.progress', 0.4) WHERE id = ?`,
      ).run(SUNDAY)
    })
    expect((await scan(request)).recordings[0]?.state).toBe('new')
    expect((await bring(request, 'all')).recordings).toHaveLength(1)
    await importOver(request)
    const { recordings } = await list(request)
    const same = recordings.filter((r) => r.name === 'Sunday morning')
    expect(same).toHaveLength(1)
    expect(same[0]).toMatchObject({ status: 'done' })
    expect(same[0]?.notes).toHaveLength(3)
  })

  test('a folder copied from another computer brings what each one has, saying what is missing', async ({
    request,
  }) => {
    const copied = mkdtempSync(join(tmpdir(), 'church-hub-copied-'))
    try {
      // AI Mixing stopped in the middle: its header is behind the samples, and its process isn't this computer's.
      makeAiMixingRecording(copied, {
        id: 'crashed',
        name: 'Crashed',
        createdAt: '2026-09-06T08:00:00.000Z',
        tracks: [{ ...kick, declared: kick.data.length / 2 }],
        manifest: { status: 'recording', durationMs: 0, pid: process.pid },
      })
      makeAiMixingRecording(copied, {
        id: 'no-vocal',
        name: 'No vocal',
        createdAt: '2026-09-05T08:00:00.000Z',
        tracks: [kick, { ...vocal, lost: true }],
        notes: [{ text: 'Too loud', track: 9, atMs: 500, by: 'user' }],
      })
      const bare = makeAiMixingRecording(copied, {
        id: '2026-09-04T08-00-00_x32',
        name: 'Its details are lost',
        createdAt: '2026-09-04T08:00:00.000Z',
        tracks: [vocal],
      })
      rmSync(join(bare, 'recording.json'))
      writeFileSync(join(bare, 'notes.json'), '[{"text": "cut o')
      makeAiMixingRecording(copied, {
        id: 'silent',
        name: 'Nothing left',
        createdAt: '2026-09-03T08:00:00.000Z',
        tracks: [{ ...kick, lost: true }],
      })
      const before = folderPrint(copied)

      const listing = await tool<{ aiMixingRecordings: number }>(
        request,
        'recording_import_browse',
        { path: copied },
      )
      expect(listing.aiMixingRecordings).toBe(4)
      const found = await scan(request, copied)
      expect(
        found.recordings.map((r) => [r.name, r.state, r.durationMs]),
      ).toEqual([
        ['Crashed', 'new', 2000],
        ['No vocal', 'new', 2000],
        [expect.stringMatching(/^2026-09-04 /), 'new', 2000],
        ['Nothing left', 'silent', 0],
      ])

      const started = await bring(request, 'all', { folder: copied })
      expect(started.recordings).toHaveLength(3)
      await importOver(request)
      expect(await recording(request, 'crashed')).toMatchObject({
        status: 'interrupted',
        durationMs: 2000,
        error: { key: 'aiMixingRecordings.interrupted' },
      })
      const sound = await samples(request, 'crashed')
      expect(sound.get(1)?.equals(kick.data)).toBe(true)
      expect(await recording(request, 'no-vocal')).toMatchObject({
        status: 'done',
        tracks: [{ name: 'Kick' }],
        notes: [{ text: 'Lead Vox: Too loud', track: null, atMs: 500 }],
        imported: {
          missing: [
            {
              key: 'aiMixingRecordings.missing.sound',
              params: { tracks: 'Lead Vox' },
            },
          ],
        },
      })
      expect(await recording(request, '2026-09-04T08-00-00_x32')).toMatchObject(
        {
          status: 'done',
          createdAt: '2026-09-04T08:00:00.000Z',
          tracks: [{ index: 9, name: 'Lead Vox' }],
          imported: {
            missing: [
              { key: 'aiMixingRecordings.missing.details' },
              { key: 'aiMixingRecordings.missing.notes' },
            ],
          },
        },
      )
      expect(await recording(request, 'silent')).toBeUndefined()
      // One recording's own folder, picked by itself.
      expect((await scan(request, bare)).recordings).toHaveLength(1)
      expect(folderPrint(copied)).toEqual(before)
    } finally {
      rmSync(copied, { recursive: true, force: true })
    }
  })

  test('waits while AI Mixing records, goes on after, and cancelling keeps what is over', async ({
    request,
  }) => {
    sunday()
    for (const [id, createdAt] of [
      ['long-1', '2026-10-01T08:00:00.000Z'],
      ['long-2', '2026-10-02T08:00:00.000Z'],
    ] as const) {
      const name = `Long ${id}`
      makeAiMixingRecording(AI_MIXING_RECORDINGS, {
        id,
        name,
        createdAt,
        tracks: [long],
      })
    }
    // Newest first: Sunday, then the long ones.
    expect((await bring(request, 'all')).recordings).toHaveLength(3)
    await expect
      .poll(async () => (await list(request)).aiMixingImport?.done, {
        intervals: [20],
      })
      .toBe(1)
    const running = makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: '2026-10-25T07-30-00_x32',
      name: 'Recording now',
      createdAt: new Date().toISOString(),
      tracks: [kick],
      manifest: { status: 'recording', pid: process.pid },
    })
    const waiting = async () => (await list(request)).aiMixingImport?.waiting
    await expect
      .poll(waiting)
      .toEqual({ key: 'aiMixingRecordings.hold.aiMixing' })
    const refusal = await tool<{ data: { text: Said } }>(
      request,
      'recording_import_ai_mixing',
      { ids: 'all' },
      409,
    )
    expect(refusal.data.text.key).toBe('aiMixingRecordings.hold.aiMixing')
    expect(
      (await scan(request)).recordings.find((r) => r.name === 'Recording now')
        ?.state,
    ).toBe('running')

    // An old one whose process id is another program's now is only a recording cut off.
    const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60_000)
    utimesSync(running, lastWeek, lastWeek)
    await expect.poll(waiting).toBeNull()

    const { cancelled } = await tool<{ cancelled: string[] }>(
      request,
      'recording_import_ai_mixing_cancel',
    )
    expect(cancelled).toContain('long-1')
    const left = (await list(request)).recordings.map((r) => r.id)
    expect(left).toContain(SUNDAY)
    expect(left).not.toContain('long-1')
    await importOver(request)
    // Nothing of it stays on the disk, and it can be brought again.
    const { dir } = await tool<{ dir: string }>(request, 'recording_files', {
      recordingId: SUNDAY,
    })
    expect(existsSync(join(dir, '..', 'long-1'))).toBe(false)
    expect(
      (await scan(request)).recordings.find((r) => r.id === 'long-1')?.state,
    ).toBe('new')
  })

  test('brings nothing while a service is live', async ({ request }) => {
    sunday()
    const obs = await startFakeObsSync()
    const saved = (
      await (await request.get('/api/livestream/obs/config')).json()
    ).data as { host: string; port: number }
    try {
      // Streaming as Church Hub connects: it reads OBS's state then.
      obs.setStreaming(true)
      await tool(request, 'obs_connect', {
        host: '127.0.0.1',
        port: obs.port,
        password: '',
      })
      await expect
        .poll(async () => (await scan(request)).hold?.key)
        .toBe('aiMixingRecordings.hold.live')
      await tool(request, 'recording_import_ai_mixing', { ids: 'all' }, 409)
      expect(await recording(request, SUNDAY)).toBeUndefined()
    } finally {
      obs.setStreaming(false)
      await request.post('/api/livestream/obs/disconnect')
      await obs.close()
      await request.put('/api/livestream/obs/config', {
        data: { host: saved.host, port: saved.port },
      })
    }
  })

  test('refuses what the disk has no room for', async ({ request }) => {
    const { freeBytes } = await scan(request)
    // The file takes no space itself, where the disk can keep one bigger than what is free.
    test.skip(process.platform === 'win32', 'NTFS sets the whole size aside')
    makeAiMixingRecording(AI_MIXING_RECORDINGS, {
      id: 'huge',
      name: 'Huge',
      createdAt: '2026-10-01T08:00:00.000Z',
      tracks: [{ ...long, silence: freeBytes + 3 * 1024 ** 3 }],
    })
    const refusal = await tool<{ data: { text: Said } }>(
      request,
      'recording_import_ai_mixing',
      { ids: 'all' },
      409,
    )
    expect(refusal.data.text.key).toBe('aiMixingRecordings.noSpace')
    expect(await recording(request, 'huge')).toBeUndefined()
  })

  test('only one who may control the mixer brings them', async ({
    request,
    baseURL,
  }) => {
    const userId = await createUser(request, ['mixing.view'])
    const token = await loginToken(baseURL as string, userId)
    for (const name of [
      'recording_import_ai_mixing_scan',
      'recording_import_ai_mixing',
      'recording_import_ai_mixing_cancel',
    ]) {
      const res = await rawRequest(
        baseURL as string,
        `/api/mixing/tools/${name}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `user_auth=${token}`,
          },
          body: JSON.stringify({ ids: 'all' }),
        },
      )
      expect(res.status, name).toBe(403)
    }
  })
})
