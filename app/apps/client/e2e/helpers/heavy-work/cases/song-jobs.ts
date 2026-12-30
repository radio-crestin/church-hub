import { expect } from '@playwright/test'
import JSZip from 'jszip'

import { setAutoUpdate } from '../../song-folder-source'
import { answerOf } from '../answer-of'
import { inventedSongs, SLIDES_PER_SONG } from '../invented-songs'
import { publishInventedSongs } from '../publish-invented-songs'
import { readRow } from '../read-row'
import type { HeavyChurch, HeavyJobCase } from '../types'

/** As long as a loaded machine may take for any of them. */
const SLOW = { timeout: 300_000 }
const SONGS = 500
/** Many more: they go so fast that a job of few is over before it is seen half way. */
const SONGS_TO_DELETE = 1500
/** How many the server saves, or deletes, in one write (SONGS_PER_WRITE of each job). */
const [ADDED_AT_ONCE, DELETED_AT_ONCE] = [50, 200]

/**
 * Some of it is saved, and more than two writes are left: the one at work may
 * end before the job is stopped, and there must be something left to stop.
 */
const isHalfway = (done: number, all: number, perWrite: number) =>
  done > 0 && all - done > 2 * perWrite

/** The songs named after the round: whole, each once, and found by a search. */
export function songJobs({
  server,
  api,
  s3,
  libraryId,
  librarySongs,
}: HeavyChurch): HeavyJobCase[] {
  const found = (round: string) =>
    readRow<{ songs: number; titles: number; slides: number; indexed: number }>(
      server.databasePath,
      `WITH mine AS (SELECT id, title FROM songs WHERE title LIKE ? || ' %')
       SELECT (SELECT count(*) FROM mine) AS songs,
              (SELECT count(DISTINCT title) FROM mine) AS titles,
              (SELECT count(*) FROM song_slides
                WHERE song_id IN (SELECT id FROM mine)) AS slides,
              (SELECT count(*) FROM songs_fts
                WHERE rowid IN (SELECT id FROM mine)) AS indexed`,
      round,
    )
  const allThere = (round: string, songs: number) =>
    expect(found(round), round).toEqual({
      songs,
      titles: songs,
      slides: songs * SLIDES_PER_SONG,
      indexed: songs,
    })
  const isPartAdded = (round: string) =>
    isHalfway(found(round).songs, SONGS, ADDED_AT_ONCE)

  const categories = new Map<string, number>()
  const addCategory = async (round: string) => {
    const { id } = await answerOf<{ id: number }>(
      await api.post('/api/categories', { data: { name: round } }),
    )
    categories.set(round, id)
    return id
  }
  const addSongs = async (round: string, categoryId?: number, from = 0) =>
    answerOf(
      await api.post('/api/songs/batch', {
        data: { songs: inventedSongs(round, SONGS, from), categoryId },
        ...SLOW,
      }),
    )
  const sources = new Map<string, string>()

  return [
    {
      job: 'songs-import',
      prepare: async (round) => void (await addCategory(round)),
      run: async (round) => {
        await addSongs(round, categories.get(round))
      },
      isHalfway: isPartAdded,
      check: (round) => allThere(round, SONGS),
    },
    {
      job: 'songs-delete',
      prepare: async (round) => {
        const categoryId = await addCategory(round)
        for (let from = 0; from < SONGS_TO_DELETE; from += SONGS) {
          await addSongs(round, categoryId, from)
        }
      },
      run: async (round) => {
        await answerOf(
          await api.delete(`/api/categories/${categories.get(round)}`, SLOW),
        )
      },
      isHalfway: (round) =>
        isHalfway(
          SONGS_TO_DELETE - found(round).songs,
          SONGS_TO_DELETE,
          DELETED_AT_ONCE,
        ),
      check: (round) => allThere(round, 0),
    },
    {
      job: 'songs-export',
      run: async () => {
        const songs = await answerOf<{ slides: unknown[] }[]>(
          await api.get(`/api/songs/export?categoryId=${libraryId}`, SLOW),
        )
        expect(songs).toHaveLength(librarySongs)
        expect(
          songs.filter(({ slides }) => slides.length === SLIDES_PER_SONG),
        ).toHaveLength(librarySongs)
      },
      check: () => allThere('Library', librarySongs),
    },
    {
      job: 'songs-exact-match',
      run: async () => {
        const candidates = inventedSongs('Library', SONGS).map(({ title }) => ({
          tempId: title,
          title,
          lyrics: '',
        }))
        const matches = await answerOf<{ verdict: string }[]>(
          await api.post('/api/songs/discovery/match', {
            data: { candidates },
            ...SLOW,
          }),
        )
        expect(matches.map(({ verdict }) => verdict)).toEqual(
          candidates.map(() => 'exact-title'),
        )
      },
      check: () => {},
    },
    {
      job: 'song-files',
      run: async () => {
        const file = await api.get(
          `/api/song-sources/export?categoryId=${libraryId}`,
          SLOW,
        )
        expect(file.status()).toBe(200)
        const { files } = await JSZip.loadAsync(await file.body())
        // A file for each song, and the list of them.
        expect(Object.keys(files)).toHaveLength(librarySongs + 1)
      },
      check: () => {},
    },
    {
      job: 'song-updates',
      prepare: async (round) => {
        const source = await publishInventedSongs(api, s3, round, SONGS)
        await setAutoUpdate(api, true)
        sources.set(round, source)
      },
      run: async (round) => {
        const sourceIds = [sources.get(round)]
        const started = await api.post('/api/song-sources/updates/run', {
          data: { sourceIds },
        })
        expect(started.status()).toBe(202)
        const state = async () =>
          answerOf<{ running: boolean; stopped: string | null }>(
            await api.get('/api/song-sources/updates'),
          )
        await expect.poll(async () => (await state()).running, SLOW).toBe(false)
        expect((await state()).stopped).toBeNull()
      },
      isHalfway: isPartAdded,
      check: (round) => {
        const { songs, titles, indexed } = found(round)
        expect({ songs, titles, indexed }).toEqual({
          songs: SONGS,
          titles: SONGS,
          indexed: SONGS,
        })
      },
    },
    {
      job: 'search-index',
      run: async () => {
        await answerOf(await api.post('/api/songs/search/rebuild', SLOW))
      },
      check: () => {
        const { songs, indexed } = readRow<{ songs: number; indexed: number }>(
          server.databasePath,
          'SELECT (SELECT count(*) FROM songs) AS songs, (SELECT count(*) FROM songs_fts) AS indexed',
        )
        expect(indexed, 'every song can be found').toBe(songs)
      },
    },
  ]
}
