import { expect } from '@playwright/test'

import { answerOf } from '../answer-of'
import { inventedSongs } from '../invented-songs'
import { readRow } from '../read-row'
import type { HeavyChurch, HeavyJobCase } from '../types'

const SLOW = { timeout: 300_000 }
const SONGS_TO_SEND = 300

/** The whole library: kept in a backup, and sent to the church's cloud. */
export function libraryJobs({
  server,
  api,
  librarySongs,
}: HeavyChurch): HeavyJobCase[] {
  return [
    {
      job: 'backup',
      run: async () => {
        const { path } = await answerOf<{ path: string }>(
          await api.post('/api/backup/local/now', SLOW),
        )
        expect(
          readRow<{ integrity_check: string }>(path, 'PRAGMA integrity_check')
            .integrity_check,
        ).toBe('ok')
        const { songs } = readRow<{ songs: number }>(
          path,
          "SELECT count(*) AS songs FROM songs WHERE title LIKE 'Library %'",
        )
        expect(songs).toBe(librarySongs)
      },
      check: () => {},
    },
    {
      job: 'cloud-sync-round',
      prepare: async (round) => {
        await answerOf(
          await api.post('/api/songs/batch', {
            data: { songs: inventedSongs(round, SONGS_TO_SEND) },
            ...SLOW,
          }),
        )
      },
      run: async () => {
        await answerOf(await api.post('/api/sync/now', SLOW))
      },
      check: async () => {
        // What the other jobs saved since goes with the next one.
        await answerOf(await api.post('/api/sync/now', SLOW))
        const { waiting } = readRow<{ waiting: number }>(
          server.databasePath,
          'SELECT count(*) AS waiting FROM sync_pending',
        )
        expect(waiting, 'changes the cloud does not have').toBe(0)
      },
    },
  ]
}
