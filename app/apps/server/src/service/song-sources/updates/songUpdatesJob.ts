import { countWaitingSongs } from './countWaitingSongs'
import { RunInterrupted } from './RunInterrupted'
import { resolveChangedSongs } from './resolveChangedSongs'
import { runSongUpdates } from './runSongUpdates'
import { recordSyncedSongs } from './songSyncNotifications'
import { getOffSourceIds } from './sourceUpdatesStore'
import { syncWaitingSongs } from './syncWaitingSongs'
import type {
  SongUpdatesHooks,
  SongUpdatesNews,
  SongUpdatesOutcome,
  SongUpdatesTask,
} from './types'
import { getRawDatabase } from '../../../db'
import type { HeavyJob, HeavyWork } from '../../heavy-work/types'
import {
  type DiscoveryMatchResult,
  fillContentHashesInTurns,
  matchVersionsInTurns,
  takeChangedLibrarySongs,
  trackLibrarySongChanges,
} from '../../songs'
import { listSongSources } from '../listSongSources'

/**
 * Songs a run has the server compare with its own index of the library: a
 * few ms each. Past them it builds an index here (some seconds, hundreds of
 * MB), so a first sync of thousands never works in the server.
 */
const ASKED_OF_SERVER = 100
const LONG_PIECE_MS = 10 * 60_000

/**
 * How long a run in the background rests, for the time it worked: it then
 * takes at most a quarter of one processor core.
 */
const REST_PER_WORK = 3
const MAX_REST_MS = 10_000

/** How many songs the task has to go through, when it says so. */
function countSongs(task: SongUpdatesTask): number {
  if (task.type === 'resolve-changed') return task.songIds.length
  if (task.type === 'check') return 0
  const off = new Set(getOffSourceIds())
  return listSongSources()
    .filter((source) => !off.has(source.id))
    .map((source) => countWaitingSongs(source))
    .reduce(
      (sum, { newCount, changedCount }) =>
        sum + newCount + (task.withChanged ? changedCount : 0),
      0,
    )
}

function createHooks(task: SongUpdatesTask, work: HeavyWork): SongUpdatesHooks {
  const tell = (news: SongUpdatesNews) => work.tell(news)
  const total = countSongs(task)
  let done = 0
  let asked = 0
  let workedSince = performance.now()
  return {
    async write(piece) {
      const written = await work.write(() =>
        getRawDatabase().transaction(piece).immediate(),
      )
      const songIds = takeChangedLibrarySongs()
      if (songIds.length > 0) tell({ type: 'songs-saved', songIds })
      return written
    },
    record: (source, synced) =>
      recordSyncedSongs(task.notificationId, source, synced),
    dealtWith(songs) {
      done += songs
      if (total > 0) tell({ type: 'progress', done, total })
    },
    expectLong: () => work.expect(LONG_PIECE_MS),
    async rest() {
      const { background, serviceInProgress } = await work.rest()
      if (background) {
        if (serviceInProgress) throw new RunInterrupted()
        const worked = performance.now() - workedSince
        await Bun.sleep(Math.min(worked * REST_PER_WORK, MAX_REST_MS))
      }
      workedSince = performance.now()
    },
    async matchVersions(songs) {
      asked += songs.length
      if (asked <= ASKED_OF_SERVER) {
        return (await work.ask(songs)) as DiscoveryMatchResult[]
      }
      work.expect(LONG_PIECE_MS)
      return matchVersionsInTurns(songs)
    },
  }
}

/**
 * The song sync, in a process of its own: checks the sources, or syncs what
 * the user approved. Every write is a short piece, whole or not at all, and
 * what was done is known by the library and the sources' own files: stopped
 * anywhere, it goes on from there when it is started again.
 */
export const songUpdatesJob: HeavyJob<
  SongUpdatesTask,
  SongUpdatesOutcome
> = async (task, work) => {
  trackLibrarySongChanges()
  const hooks = createHooks(task, work)
  await fillContentHashesInTurns(hooks.write)
  switch (task.type) {
    case 'check':
      return runSongUpdates(task, hooks)
    case 'sync-waiting':
      await syncWaitingSongs(hooks, task.withChanged)
      return 'done'
    case 'resolve-changed':
      await resolveChangedSongs(task.sourceId, task.songIds, task.action, hooks)
      return 'done'
  }
}
