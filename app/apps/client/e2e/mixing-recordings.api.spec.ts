import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { type APIRequestContext, expect, test } from '@playwright/test'

import { connectFreshPracticeMixer } from './helpers/practice-mixer'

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
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function recordingNamed(request: APIRequestContext, id: string) {
  const list = await tool<{ recordings: Recording[] }>(
    request,
    'recording_list',
  )
  return list.recordings.find((r) => r.id === id)
}

test.describe('Mixing: recordings on the practice mixer', () => {
  let id = ''

  test.beforeAll(async ({ request }) => {
    const res = await connectFreshPracticeMixer(request)
    expect(res.status()).toBe(200)
  })

  test.afterAll(async ({ request }) => {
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

    const pending = (
      await tool<{ pending: unknown[] }>(request, 'usb_routing_pending')
    ).pending
    expect(pending).toHaveLength(1)

    await expect(async () => {
      const recording = await recordingNamed(request, id)
      expect(recording?.durationMs).toBeGreaterThan(500)
    }).toPass({ timeout: 5000 })
  })

  test('a pause leaves a note, and notes land at the moment', async ({
    request,
  }) => {
    const paused = await tool<Recording>(request, 'recording_pause')
    expect(paused.pausedAt).not.toBeNull()
    await wait(400)
    const resumed = await tool<Recording>(request, 'recording_resume')
    expect(resumed.pausedAt).toBeNull()
    const pauseNote = resumed.notes.find((n) => n.by === 'auto')
    expect(pauseNote?.text).toBe('Paused')
    expect(pauseNote?.pausedForMs).toBeGreaterThanOrEqual(300)

    const note = await tool<Note>(request, 'recording_note_add', {
      recordingId: id,
      text: 'Snare mic swapped',
      track: 1,
    })
    expect(note.atMs).toBeGreaterThan(0)
    expect(note.track).toBe(1)
    expect(note.by).toBe('user')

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
    await wait(800)
    const stopped = await tool<Recording>(request, 'recording_stop')
    expect(stopped.status).toBe('done')
    expect(stopped.durationMs).toBeGreaterThan(1000)
    expect(
      (await tool<{ pending: unknown[] }>(request, 'usb_routing_pending'))
        .pending,
    ).toHaveLength(0)

    const files = await tool<{
      dir: string
      sampleRate: number
      tracks: { file: string }[]
      notes: Note[]
    }>(request, 'recording_files', { recordingId: id })
    expect(files.sampleRate).toBe(48000)
    expect(files.notes).toHaveLength(3)
    for (const track of files.tracks) {
      expect(existsSync(track.file)).toBe(true)
      // 24-bit mono at 48 kHz: well over a second of samples.
      expect(statSync(track.file).size).toBeGreaterThan(48000 * 3)
    }
  })

  test('a local backup copies the audio only when chosen', async ({
    request,
  }) => {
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
    expect(
      (await tool<{ pending: unknown[] }>(request, 'usb_routing_pending'))
        .pending,
    ).toHaveLength(1)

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

    const stopped = await tool<{ status: string; restoreError?: string }>(
      request,
      'playback_stop',
    )
    expect(stopped.status).toBe('stopped')
    expect(stopped.restoreError).toBeUndefined()
    expect(
      (await tool<{ pending: unknown[] }>(request, 'usb_routing_pending'))
        .pending,
    ).toHaveLength(0)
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
