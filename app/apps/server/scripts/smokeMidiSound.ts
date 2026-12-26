import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { buildMidiFile } from '../../client/e2e/helpers/midi-file'

const TUNE_SECONDS = 4

/**
 * Links a MIDI file to a song and plays it: its helper process finds the
 * verses' times and renders the sound with the embedded SoundFont. True when
 * the audio in `dataDir` is the tune's length and isn't silent.
 */
export async function smokeMidiSound(
  baseUrl: string,
  cookie: string,
  dataDir: string,
): Promise<boolean> {
  async function api<T>(
    method: string,
    path: string,
    body?: unknown,
  ): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    if (!response.ok) {
      throw new Error(`${method} ${path} answered ${response.status}`)
    }
    return ((await response.json()) as { data: T }).data
  }

  const folder = join(realpathSync(dataDir), 'smoke-midi')
  mkdirSync(folder)
  writeFileSync(join(folder, 'smoke.mid'), buildMidiFile(TUNE_SECONDS))
  const song = await api<{ id: number }>('POST', '/api/songs', {
    title: 'Smoke',
    slides: ['One', 'Two'].map((content, sortOrder) => ({
      content,
      sortOrder,
    })),
  })
  const { id: folderId } = await api<{ id: number }>(
    'POST',
    '/api/music/folders',
    { path: folder, name: 'Smoke' },
  )
  await api('POST', `/api/music/folders/${folderId}/sync`)
  const [file] = await api<{ id: number }[]>(
    'GET',
    `/api/music/files?folderId=${folderId}`,
  )
  await api('POST', '/api/music/song-links', {
    links: [{ fileId: file?.id, songId: song.id }],
  })

  const { timing } = await api<{ timing: { times: number[] } }>(
    'GET',
    `/api/music/files/${file?.id}/timing`,
  )
  await api('POST', `/api/music/files/${file?.id}/timing/play`, { repeats: 1 })
  const [sound] = [...new Bun.Glob('*.wav').scanSync(join(dataDir, 'midi'))]
  if (timing.times.length !== 2 || !sound) return false
  const wav = readFileSync(join(dataDir, 'midi', sound))
  const byteRate = wav.readUInt32LE(28)
  return (
    wav.length / byteRate > TUNE_SECONDS &&
    wav.subarray(44).some((byte) => byte !== 0)
  )
}
