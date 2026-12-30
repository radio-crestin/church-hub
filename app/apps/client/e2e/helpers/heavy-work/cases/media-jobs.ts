import {
  globSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect } from '@playwright/test'

import { largeVideo } from '../../large-media'
import { buildHymnFile, buildMidiFile } from '../../midi-file'
import { PROBLEM_MIX, writeProblemMix } from '../../problem-mix'
import { answerOf } from '../answer-of'
import { cookieOf } from '../cookie-of'
import { inventedTitle } from '../invented-songs'
import { readSlowly } from '../read-slowly'
import type { HeavyChurch, HeavyJobCase } from '../types'

const SLOW = { timeout: 300_000 }
const PPT = fileURLToPath(
  new URL('../../../fixtures/Se cuvine.ppt', import.meta.url),
)
/** Where a server run from source keeps the sound it made. */
const MIDI_CACHE = fileURLToPath(
  new URL('../../../../../../data/midi', import.meta.url),
)
const VIDEO_MIB = 64
const MUSIC_FILES = 5
/** Phones far away, each reading the start of the video at its own pace. */
const PHONES = 4

/** Pictures, sounds and slides: files made or read, not the library's songs. */
export function mediaJobs({
  server,
  api,
  folder,
}: HeavyChurch): HeavyJobCase[] {
  const tool = async <T>(name: string, data: object = {}) =>
    answerOf<T>(await api.post(`/api/mixing/tools/${name}`, { data, ...SLOW }))
  const items = new Map<string, string>()
  const recordings = new Map<string, string>()
  const musicFolders = new Map<string, number>()
  let slides: unknown

  return [
    {
      job: 'ppt-convert',
      run: async () => {
        const converted = await answerOf(
          await api.post('/api/convert/ppt-to-pptx', {
            data: {
              data: readFileSync(PPT).toString('base64'),
              filename: 'Se cuvine.ppt',
            },
            ...SLOW,
          }),
        )
        slides ??= converted
        expect(converted, 'the same slides each time').toEqual(slides)
      },
      check: () => {},
    },
    {
      job: 'midi',
      prepare: async (round) => {
        const program = await answerOf<{ id: number }>(
          await api.post('/api/schedules', { data: { title: round } }),
        )
        const song = await answerOf<{ id: number }>(
          await api.post('/api/songs', {
            data: {
              title: `Tune of ${round}`,
              slides: ['One', 'Two'].map((content, sortOrder) => ({
                content,
                sortOrder,
              })),
            },
          }),
        )
        const item = await answerOf<{ id: number }>(
          await api.post(`/api/schedules/${program.id}/items`, {
            data: { songId: song.id },
          }),
        )
        items.set(round, `/api/schedules/${program.id}/items/${item.id}/midi`)
      },
      run: async (round) => {
        const { hash } = await answerOf<{ hash: string }>(
          await api.put(`${items.get(round)}?name=${round}.mid`, {
            headers: { 'Content-Type': 'audio/midi' },
            // Its name in the file: a tune met before has its sound already.
            data: buildHymnFile([60, 60, 60, 60], 2, `${round} ${Date.now()}`),
            ...SLOW,
          }),
        )
        const sounds = () => globSync(join(MIDI_CACHE, `${hash}-*.wav`))
        // Asked each time, so that the wait ends with a server that was stopped.
        const whileServerRuns = async () => {
          await api.get('/ping')
          return sounds()
        }
        await expect.poll(whileServerRuns, SLOW).toHaveLength(1)
        const [sound] = sounds() as [string]
        const wav = readFileSync(sound)
        rmSync(sound)
        expect(wav.readUInt32LE(4) + 8, 'the sound is whole').toBe(wav.length)
      },
      check: () => {},
    },
    {
      job: 'mixer-analysis',
      prepare: async (round) => {
        const mix = join(folder, round)
        mkdirSync(mix)
        writeProblemMix(mix, round)
        await api.post('/api/mixing/connect', { data: { kind: 'practice' } })
        const { recording } = await tool<{ recording: { id: string } }>(
          'recording_import',
          { path: mix, name: round },
        )
        recordings.set(round, recording.id)
        const statusOf = async () => {
          const { recordings: all } = await tool<{
            recordings: { id: string; status: string }[]
          }>('recording_list')
          return all.find(({ id }) => id === recording.id)?.status
        }
        await expect.poll(statusOf, SLOW).toBe('done')
      },
      run: async (round) => {
        const { tracks } = await tool<{ tracks: { name: string }[] }>(
          'recording_analyze',
          { recordingId: recordings.get(round) },
        )
        expect(tracks.map(({ name }) => name)).toEqual(PROBLEM_MIX.tracks)
      },
      check: () => {},
    },
    {
      job: 'song-suggestions',
      prepare: async (round) => {
        const music = join(folder, `music ${round}`)
        mkdirSync(music)
        for (let i = 0; i < MUSIC_FILES; i++) {
          const name = `${inventedTitle('Library', i)}.mid`
          writeFileSync(join(music, name), buildMidiFile(2))
        }
        const { id } = await answerOf<{ id: number }>(
          await api.post('/api/music/folders', {
            data: { path: music, name: round },
          }),
        )
        await answerOf(await api.post(`/api/music/folders/${id}/sync`))
        musicFolders.set(round, id)
      },
      run: async (round) => {
        const files = await answerOf<{ id: number; filename: string }[]>(
          await api.get(`/api/music/files?folderId=${musicFolders.get(round)}`),
        )
        const suggestions = await answerOf<
          { fileId: number; song: { title: string } }[]
        >(await api.get('/api/music/song-suggestions', SLOW))
        const songOf = (fileId: number) =>
          suggestions.find((suggestion) => suggestion.fileId === fileId)?.song
            .title
        expect(files).toHaveLength(MUSIC_FILES)
        for (const { id, filename } of files) {
          expect(`${songOf(id)}.mid`).toBe(filename)
        }
      },
      check: () => {},
    },
    {
      // Kept as it comes, and read by phones while the slides change.
      job: null,
      run: async (round) => {
        const video = largeVideo(VIDEO_MIB)
        const { id } = await answerOf<{ id: string }>(
          await api.post(`/api/media/backgrounds?name=${round}.webm`, {
            headers: { 'Content-Type': 'video/webm' },
            data: video,
            ...SLOW,
          }),
        )
        const path = `/api/media/backgrounds/${id}`
        const read = async () => {
          expect((await (await api.get(path, SLOW)).body()).equals(video)).toBe(
            true,
          )
        }
        const cookie = await cookieOf(api)
        const phones = Array.from({ length: PHONES }, () =>
          readSlowly(`${server.baseURL}${path}`, cookie, video),
        )
        await Promise.all([read(), ...phones])
      },
      check: () => {},
    },
  ]
}
