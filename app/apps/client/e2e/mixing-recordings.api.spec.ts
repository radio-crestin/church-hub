import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'
import { replaceTakeFile } from './helpers/replace-take-file'
import { clearNotifications } from './helpers/song-folder-source'

/**
 * Multitrack recording and the virtual soundcheck on the practice mixer: its
 * USB card (the audio process's `practice` device) plays a band on 32 inputs.
 * A recording asks before changing the USB routing, changes it through the
 * change log, and puts it back on stop; playback switches the channels to USB
 * and back the same way.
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

interface Note {
  id: string
  text: string
  track: number | null
  atMs: number | null
  by: string
  pausedForMs: number | null
}

interface Recording {
  id: string
  name: string
  status: string
  durationMs: number
  pausedAt: string | null
  tracks: { index: number; channel: number; name: string; file: string }[]
  routing: { changed: { address: string }[] }
  notes: Note[]
  droppedFrames: number
}

interface MixerChange {
  t: number
  address: string
  paused?: true
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** A tool the server refuses: its status and answer (`data.text`: the refusal in the person's words). */
async function refused(
  request: APIRequestContext,
  name: string,
  data: object = {},
): Promise<{
  status: number
  error: string
  text?: { key: string; params?: Record<string, unknown> }
}> {
  const res = await request.post(`/api/mixing/tools/${name}`, { data })
  const body = await res.json()
  return { status: res.status(), error: body.error, text: body.data?.text }
}

/** Restore points on the console connected now: one a stopped run left on another console doesn't count. */
async function pendingCount(request: APIRequestContext): Promise<number> {
  const { consoleId } = await tool<{ consoleId: string }>(
    request,
    'usb_routing_get',
  )
  const { pending } = await tool<{ pending: { consoleId: string }[] }>(
    request,
    'usb_routing_pending',
  )
  return pending.filter((p) => p.consoleId === consoleId).length
}

const setFader = (request: APIRequestContext, channel: number, value: number) =>
  tool(request, 'osc_set_parameter', {
    params: [
      {
        address: `/ch/${String(channel).padStart(2, '0')}/mix/fader`,
        value,
      },
    ],
  })

/** A mono 16-bit WAV of silence at `rate`. */
function silentWav(rate: number, frames: number) {
  const data = frames * 2
  const wav = Buffer.alloc(44 + data)
  wav.write('RIFF', 0)
  wav.writeUInt32LE(36 + data, 4)
  wav.write('WAVEfmt ', 8)
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(rate, 24)
  wav.writeUInt32LE(rate * 2, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36)
  wav.writeUInt32LE(data, 40)
  return wav
}

async function recordingNamed(request: APIRequestContext, id: string) {
  const list = await tool<{ recordings: Recording[] }>(
    request,
    'recording_list',
  )
  return list.recordings.find((r) => r.id === id)
}

test.describe('Mixing: recordings on the practice mixer', () => {
  let id = ''
  let pauseNote: Note | undefined
  let resumedAtMs = Number.NaN
  let note: Note | undefined

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
    await clearNotifications(request)
    await request.post('/api/mixing/disconnect')
  })

  test('says which card the next recording uses before it starts', async ({
    request,
  }) => {
    const settings = await tool<{
      audioDevice: { id: string; channels: number; sampleRate: number } | null
    }>(request, 'recording_settings')
    expect(settings.audioDevice).toMatchObject({
      id: 'practice',
      channels: 32,
      sampleRate: 48000,
    })
    const { devices } = await tool<{ devices: { id: string }[] }>(
      request,
      'osc_list_audio_devices',
    )
    expect(devices.map((d) => d.id)).toContain('practice')
  })

  test('asks before changing the USB routing, then records every input', async ({
    request,
  }) => {
    const asked = await tool<{ status: string }>(request, 'recording_start', {
      name: 'Sunday rehearsal',
    })
    expect(asked.status).toBe('needs_routing')

    const started = await tool<{
      status: string
      recording: Recording
      disk: { freeBytes: number; secondsLeft: number }
    }>(request, 'recording_start', {
      name: 'Sunday rehearsal',
      routing: 'apply',
    })
    expect(started.status).toBe('recording')
    expect(started.recording.tracks).toHaveLength(32)
    expect(started.recording.routing.changed.length).toBeGreaterThan(0)
    expect(started.disk.secondsLeft).toBeGreaterThan(0)
    id = started.recording.id

    expect(await pendingCount(request)).toBe(1)
    const { pending } = await tool<{
      pending: { owner: string; label: string; holder: unknown }[]
    }>(request, 'usb_routing_pending')
    // The banner names it in the person's language, agents read the English label.
    const point = pending.find(
      (p) => p.label === 'Recording "Sunday rehearsal"',
    )
    expect(point).toMatchObject({
      owner: 'recording',
      holder: {
        key: 'label.recordingHolder',
        params: { name: { key: 'raw', params: { value: 'Sunday rehearsal' } } },
      },
    })

    await expect(async () => {
      const recording = await recordingNamed(request, id)
      expect(recording?.durationMs).toBeGreaterThan(500)
    }).toPass({ timeout: 15_000 })
  })

  test('a pause leaves a note, and notes land at the moment', async ({
    request,
  }) => {
    const paused = await tool<Recording>(request, 'recording_pause')
    expect(paused.pausedAt).not.toBeNull()
    // Made while paused: filed where the audio goes on.
    await setFader(request, 3, -7)
    await wait(400)
    const resumed = await tool<Recording>(request, 'recording_resume')
    expect(resumed.pausedAt).toBeNull()
    resumedAtMs = resumed.durationMs
    pauseNote = resumed.notes.find((n) => n.by === 'auto')
    expect(pauseNote?.text).toBe('Paused')
    expect(pauseNote?.pausedForMs).toBeGreaterThanOrEqual(300)

    // Some audio after the pause, for the note to land in.
    await wait(300)
    // A note between two mixer changes.
    await setFader(request, 4, -3)
    note = await tool<Note>(request, 'recording_note_add', {
      recordingId: id,
      text: 'Snare mic swapped',
      track: 1,
    })
    await setFader(request, 5, -3)
    expect(note?.atMs).toBeGreaterThan(0)
    expect(note?.track).toBe(1)
    expect(note?.by).toBe('user')

    const whole = await tool<Note>(request, 'recording_note_add', {
      recordingId: id,
      text: 'Good take',
      atMs: null,
    })
    expect(whole.atMs).toBeNull()

    const edited = await tool<Note>(request, 'recording_note_update', {
      recordingId: id,
      noteId: pauseNote?.id,
      text: 'Paused for the announcements',
    })
    expect(edited.text).toBe('Paused for the announcements')
  })

  test('stops: the tracks are on disk and the routing is put back', async ({
    request,
  }) => {
    // Long enough to have audio on disk, by the recording's own clock.
    await expect
      .poll(async () => (await recordingNamed(request, id))?.durationMs ?? 0)
      .toBeGreaterThan(1200)
    const stopped = await tool<Recording>(request, 'recording_stop')
    expect(stopped.status).toBe('done')
    expect(stopped.durationMs).toBeGreaterThan(1000)
    // Every frame of 32 inputs reached the disk, and the list says so too.
    expect(stopped.droppedFrames).toBe(0)
    expect((await recordingNamed(request, id))?.droppedFrames).toBe(0)
    expect(await pendingCount(request)).toBe(0)

    const files = await tool<{
      dir: string
      sampleRate: number
      tracks: { file: string }[]
      notes: Note[]
    }>(request, 'recording_files', { recordingId: id })
    expect(files.sampleRate).toBe(48000)
    expect(files.notes).toHaveLength(3)

    // The timeline runs on the audio's clock, pauses left out, as the notes do.
    const timeline = await tool<{ changes: MixerChange[] }>(
      request,
      'recording_mixer_timeline',
      { recordingId: id, format: 'data' },
    )
    const held = timeline.changes.find((c) => c.address === '/ch/03/mix/fader')
    expect(held?.paused).toBe(true)
    // At the frame the audio went on from (the length when it resumed), whenever the server got round to it.
    expect(Math.abs((held?.t ?? Number.NaN) - resumedAtMs)).toBeLessThan(2)
    expect(resumedAtMs).toBeGreaterThanOrEqual((pauseNote?.atMs ?? 0) - 1)
    // The note lands between the two changes, however long the server took over each: the audio's clock corrects
    // itself by at most 250 ms as the audio process counts its frames (AHEAD_MS).
    const at = (address: string) =>
      timeline.changes.find((c) => c.address === address)?.t ?? Number.NaN
    expect(note?.atMs).toBeGreaterThan(at('/ch/04/mix/fader') - 250)
    expect(note?.atMs).toBeLessThan(at('/ch/05/mix/fader') + 250)
    for (const change of timeline.changes) {
      expect(change.t).toBeLessThanOrEqual(stopped.durationMs + 50)
    }
    for (const track of files.tracks) {
      expect(existsSync(track.file)).toBe(true)
      // 24-bit mono at 48 kHz: well over a second of samples.
      expect(statSync(track.file).size).toBeGreaterThan(48000 * 3)
    }
  })

  test('a local backup copies the audio only when chosen', async ({
    request,
  }) => {
    // Two backups of the whole test library (backup.api.spec.ts).
    test.slow()
    const folder = mkdtempSync(join(tmpdir(), 'ch-rec-backup-'))
    try {
      await request.put('/api/backup/config', {
        data: { localBackupPath: folder },
      })
      expect((await request.post('/api/backup/local/now')).ok()).toBeTruthy()
      expect(existsSync(join(folder, 'church-hub-recordings'))).toBe(false)

      const settings = await tool<{ audioInBackups: boolean }>(
        request,
        'recording_settings',
        { audioInBackups: true },
      )
      expect(settings.audioInBackups).toBe(true)
      expect((await request.post('/api/backup/local/now')).ok()).toBeTruthy()
      const copied = readdirSync(join(folder, 'church-hub-recordings', id))
      expect(copied.filter((f) => f.endsWith('.wav'))).toHaveLength(32)
    } finally {
      await tool(request, 'recording_settings', { audioInBackups: false })
      await request.put('/api/backup/config', {
        data: { localBackupPath: null },
      })
      rmSync(folder, { recursive: true, force: true })
    }
  })

  test('an audio copy that fails keeps the database backup, its time and the pruning', async ({
    request,
  }) => {
    const folder = mkdtempSync(join(tmpdir(), 'ch-rec-backup-'))
    // A file where the audio folder goes: copying the audio fails.
    writeFileSync(join(folder, 'church-hub-recordings'), 'not a folder')
    // The time is kept to the second.
    const startedAt = Math.floor(Date.now() / 1000) * 1000
    try {
      await request.put('/api/backup/config', {
        data: { localBackupPath: folder, maxBackups: 1 },
      })
      await tool(request, 'recording_settings', { audioInBackups: true })
      for (let i = 0; i < 2; i++) {
        const res = await request.post('/api/backup/local/now')
        expect(res.status()).toBe(200)
        const { data } = await res.json()
        expect(data.success).toBe(true)
        expect(data.audioError).toBeTruthy()
      }
      const status = (await (await request.get('/api/backup/status')).json())
        .data as { lastLocalBackupAt: number | null }
      expect(status.lastLocalBackupAt).toBeGreaterThanOrEqual(startedAt)
      expect(readdirSync(folder).filter((f) => f.endsWith('.db'))).toHaveLength(
        1,
      )
    } finally {
      await tool(request, 'recording_settings', { audioInBackups: false })
      await request.put('/api/backup/config', {
        data: { localBackupPath: null, maxBackups: 5 },
      })
      rmSync(folder, { recursive: true, force: true })
    }
  })

  test('a restored backup brings back missing tracks, never a file outside the recordings', async ({
    request,
  }) => {
    const folder = mkdtempSync(join(tmpdir(), 'ch-rec-restore-'))
    const outside = mkdtempSync(join(tmpdir(), 'ch-rec-outside-'))
    const escaped = join(outside, 'escaped.wav')
    const crafted = 'crafted-recording'
    try {
      await request.put('/api/backup/config', {
        data: { localBackupPath: folder },
      })
      await tool(request, 'recording_settings', { audioInBackups: true })
      const made = await request.post('/api/backup/local/now')
      const { data } = await made.json()
      expect(data.audioError).toBeUndefined()

      // The backup's database gets a recording whose track points outside the recordings, with its "copy" beside.
      const db = new DatabaseSync(data.path)
      db.exec(
        'CREATE TEMP TABLE copied AS SELECT * FROM mixing_recordings WHERE id = ' +
          `'${id}'`,
      )
      db.prepare('UPDATE copied SET id = ?, tracks = ?').run(
        crafted,
        JSON.stringify([
          {
            index: 1,
            input: 'In 1',
            channels: [1],
            channel: 1,
            name: 'Escaped',
            file: escaped,
          },
        ]),
      )
      db.exec('INSERT INTO mixing_recordings SELECT * FROM copied')
      db.close()
      mkdirSync(join(folder, 'church-hub-recordings', crafted), {
        recursive: true,
      })
      writeFileSync(
        join(folder, 'church-hub-recordings', crafted, 'escaped.wav'),
        'RIFF',
      )

      // A real track missing on this computer comes back from the backup.
      const files = await tool<{ tracks: { index: number; file: string }[] }>(
        request,
        'recording_files',
        { recordingId: id },
      )
      const lost = files.tracks.find((t) => t.index === 4)?.file as string
      rmSync(lost)

      const restored = await request.post('/api/backup/local/restore', {
        data: { fileName: data.fileName },
      })
      expect((await restored.json()).data.success).toBe(true)
      expect(existsSync(lost)).toBe(true)
      expect(existsSync(escaped)).toBe(false)
    } finally {
      await request.post('/api/mixing/tools/recording_delete', {
        data: { recordingId: crafted },
      })
      await tool(request, 'recording_settings', { audioInBackups: false })
      await request.put('/api/backup/config', {
        data: { localBackupPath: null },
      })
      rmSync(folder, { recursive: true, force: true })
      rmSync(outside, { recursive: true, force: true })
    }
  })

  test('plays back through the channels, then switches them back', async ({
    request,
  }) => {
    const playing = await tool<{
      status: string
      channels: number[]
      tracks: unknown[]
    }>(request, 'playback_start', { recordingId: id, only: [1, 2, 3] })
    expect(playing.status).toBe('playing')
    expect(playing.tracks).toHaveLength(3)
    expect(playing.channels.length).toBeGreaterThan(0)
    expect(await pendingCount(request)).toBe(1)

    const muted = await tool<{
      status: string
      tracks: { index: number; mute: boolean }[]
    }>(request, 'playback_update', {
      paused: true,
      tracks: [{ index: 1, mute: true }],
      seekMs: 200,
    })
    expect(muted.status).toBe('paused')
    expect(muted.tracks[0]?.mute).toBe(true)

    const status = await tool<{ playback: { positionMs: number } | null }>(
      request,
      'playback_status',
    )
    expect(status.playback?.positionMs).toBeCloseTo(200, -2)
    // The pages' own reading of it, which loads none of the mixing tools.
    const read = await request.get('/api/mixing/playback')
    expect((await read.json()).data).toEqual(status.playback)

    await tool(request, 'playback_update', {
      loop: { startMs: 100, endMs: 300 },
    })
    const pastLoop = await tool<{ positionMs: number }>(
      request,
      'playback_update',
      { seekMs: 900 },
    )
    expect(pastLoop.positionMs).toBeCloseTo(900, -1)

    const stopped = await tool<{ status: string; restoreError?: string }>(
      request,
      'playback_stop',
    )
    expect(stopped.status).toBe('stopped')
    expect(stopped.restoreError).toBeUndefined()
    expect(await pendingCount(request)).toBe(0)
  })

  test('refuses to play a track at another rate than the recording', async ({
    request,
  }) => {
    const files = await tool<{ tracks: { index: number; file: string }[] }>(
      request,
      'recording_files',
      { recordingId: id },
    )
    const first = files.tracks.find((t) => t.index === 1)
    if (!first) throw new Error('no track 1')
    replaceTakeFile(first.file, silentWav(44100, 44100))
    const res = await request.post('/api/mixing/tools/playback_start', {
      data: { recordingId: id, only: [1] },
    })
    expect(res.ok()).toBe(false)
    expect(await res.text()).toContain('44100 Hz')
    expect(await pendingCount(request)).toBe(0)
  })

  test('a recording and a playback never run together, and a restore waits for its owner', async ({
    request,
  }) => {
    await tool(request, 'playback_start', { recordingId: id, only: [2, 3] })
    expect(await pendingCount(request)).toBe(1)
    const noRecording = await refused(request, 'recording_start', {
      name: 'Second take',
      routing: 'apply',
    })
    expect(noRecording.status).toBe(409)
    expect(noRecording.error).toContain('"Sunday rehearsal" is playing')
    expect(noRecording.text).toEqual({
      key: 'busy.playback',
      params: { name: 'Sunday rehearsal' },
    })
    for (const data of [{}, { discard: true }]) {
      const restore = await refused(request, 'usb_routing_restore', data)
      expect(restore.status).toBe(409)
      expect(restore.text?.key).toBe('busy.playback')
    }
    await tool(request, 'playback_stop')
    expect(await pendingCount(request)).toBe(0)

    const second = await tool<{ recording: Recording }>(
      request,
      'recording_start',
      { name: 'Second take', routing: 'apply' },
    )
    expect(await pendingCount(request)).toBe(1)
    const noPlayback = await refused(request, 'playback_start', {
      recordingId: id,
      only: [2, 3],
    })
    expect(noPlayback.status).toBe(409)
    expect(noPlayback.text).toEqual({
      key: 'busy.recording',
      params: { name: 'Second take' },
    })
    const restore = await refused(request, 'usb_routing_restore')
    expect(restore.status).toBe(409)
    expect(restore.text?.key).toBe('busy.recording')
    const noSecondStart = await refused(request, 'recording_start', {
      routing: 'apply',
    })
    expect(noSecondStart.text?.key).toBe('busy.recording')

    const stopped = await tool<Recording>(request, 'recording_stop')
    expect(stopped.id).toBe(second.recording.id)
    expect(await pendingCount(request)).toBe(0)
    await tool(request, 'recording_delete', {
      recordingId: second.recording.id,
    })
  })

  test('two starts at once give one recording, and a stop during the start stops it', async ({
    request,
  }) => {
    const both = await Promise.all(
      ['Twin A', 'Twin B'].map((name) =>
        request.post('/api/mixing/tools/recording_start', {
          data: { name, routing: 'apply' },
        }),
      ),
    )
    expect(both.map((r) => r.status()).sort()).toEqual([200, 409])
    const stopped = await tool<Recording>(request, 'recording_stop')
    expect(stopped.status).toBe('done')
    await tool(request, 'recording_delete', { recordingId: stopped.id })

    const starting = request.post('/api/mixing/tools/recording_start', {
      data: { name: 'Stopped at once', routing: 'apply' },
    })
    // The stop comes while the start is still on its way.
    await wait(30)
    const stop = await tool<Recording>(request, 'recording_stop')
    expect(stop.name).toBe('Stopped at once')
    expect(stop.status).not.toBe('recording')
    expect((await starting).status()).toBe(200)
    expect(await pendingCount(request)).toBe(0)
    await tool(request, 'recording_delete', { recordingId: stop.id })
  })

  test('a playback that would switch a solo-loop channel to USB is refused before anything changes', async ({
    request,
  }) => {
    const { consoles } = (
      await (await request.get('/api/mixing/consoles')).json()
    ).data as { consoles: { id: string; active: boolean }[] }
    const deviceId = consoles.find((c) => c.active)?.id
    await tool(request, 'device_update', {
      deviceId,
      soloLoop: { channels: [3] },
    })
    try {
      const loop = await refused(request, 'playback_start', {
        recordingId: id,
        only: [2, 3],
      })
      expect(loop.status).toBe(409)
      expect(loop.error).toContain('solo loop')
      expect(loop.text?.key).toBe('busy.routingHeld')
      expect(JSON.stringify(loop.text)).toContain('conflict.soloLoopChannel')
      expect(await pendingCount(request)).toBe(0)
      const status = await tool<{ playback: unknown }>(
        request,
        'playback_status',
      )
      expect(status.playback).toBeNull()
    } finally {
      await tool(request, 'device_update', { deviceId, soloLoop: null })
    }
  })

  test('a playback whose player does not start again ends, and its channels go back', async ({
    request,
  }) => {
    const files = await tool<{
      mixerType: string | null
      tracks: { index: number; file: string; tap?: string }[]
    }>(request, 'recording_files', { recordingId: id })
    // An X32 records its inputs off the card: no X Air tap (mixcheck takes them as before the desk).
    expect(files.mixerType).toBe('x32')
    expect(files.tracks.some((t) => t.tap !== undefined)).toBe(false)
    // Track 1 was made 44.1 kHz above: these play tracks 2 and 3.
    const second = files.tracks.find((t) => t.index === 2)?.file as string
    await tool(request, 'playback_start', { recordingId: id, only: [2, 3] })
    const beyond = await refused(request, 'playback_update', {
      tracks: [{ index: 2, channel: 40 }],
    })
    expect(beyond.status).toBe(400)

    renameSync(second, `${second}.aside`)
    try {
      const moved = await refused(request, 'playback_update', {
        tracks: [{ index: 2, channel: 9 }],
      })
      expect(moved.status).not.toBe(200)
    } finally {
      renameSync(`${second}.aside`, second)
    }
    const status = await tool<{ playback: unknown }>(request, 'playback_status')
    expect(status.playback).toBeNull()
    expect(await pendingCount(request)).toBe(0)
  })

  test('exports stems only to a full path, and never over a file already there', async ({
    request,
  }) => {
    const relative = await refused(request, 'recording_export_stems', {
      recordingId: id,
      folder: 'stems',
    })
    expect(relative.status).toBe(400)
    const folder = mkdtempSync(join(tmpdir(), 'ch-rec-stems-'))
    try {
      const first = await tool<{ files: string[] }>(
        request,
        'recording_export_stems',
        { recordingId: id, folder },
      )
      expect(new Set(first.files).size).toBe(first.files.length)
      const kept = first.files[0] as string
      writeFileSync(kept, 'mine')
      const second = await tool<{ files: string[] }>(
        request,
        'recording_export_stems',
        { recordingId: id, folder },
      )
      expect(second.files[0]).toBe(kept.replace(/\.wav$/, ' (2).wav'))
      expect(statSync(kept).size).toBe(4)
      expect(readdirSync(folder)).toHaveLength(first.files.length * 2)
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  })

  test('renames and deletes it with its files', async ({ request }) => {
    const renamed = await tool<Recording>(request, 'recording_update', {
      recordingId: id,
      name: 'Rehearsal, 14 Oct',
    })
    expect(renamed.name).toBe('Rehearsal, 14 Oct')
    const files = await tool<{ dir: string }>(request, 'recording_files', {
      recordingId: id,
    })
    await tool(request, 'recording_delete', { recordingId: id })
    expect(await recordingNamed(request, id)).toBeUndefined()
    expect(existsSync(files.dir)).toBe(false)
  })
})
