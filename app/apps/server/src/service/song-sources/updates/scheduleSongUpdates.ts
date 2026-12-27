import { isOnline } from './isOnline'
import { checkSongSources } from './songUpdatesRunner'
import { getAutoUpdateSongs } from './sourceUpdatesStore'
import type { SongUpdatesOutcome } from './types'
import { createLogger } from '../../../utils/logger'
import { mayRun } from '../../automations/gate/mayRun'
import { recordRun } from '../../automations/runs/recordRun'
import { serviceInProgress } from '../../heavy-work/serviceInProgress'

const logger = createLogger('song-updates')

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
/** A bit after start, so opening the app comes first. */
const START_DELAY_MS = 30_000
/** While a service is live: soon enough to go on once it is over. */
const AFTER_SERVICE_MS = 5 * MINUTE_MS
const DAILY_MS = 24 * HOUR_MS

/**
 * The delays a test server uses instead, to see a check wait and go on:
 * CHURCH_HUB_SONG_UPDATES_AT_START as a number of milliseconds.
 */
const TEST_DELAY_MS = Number(process.env.CHURCH_HUB_SONG_UPDATES_AT_START) || 0

/** Checks in a row that failed or found no internet. */
let failures = 0

async function runInBackground(
  sourceIds?: string[],
): Promise<SongUpdatesOutcome> {
  if (serviceInProgress()) {
    logger.info('A service is live: the song sources are checked after it')
    return 'interrupted'
  }
  if (!(await isOnline())) {
    logger.info('No internet connection: the song sources are checked later')
    return 'failed'
  }
  return checkSongSources({ background: true, sourceIds })
}

/** When to go on after a check that did not finish. */
function retryDelay(outcome: SongUpdatesOutcome): number {
  if (outcome === 'interrupted') return TEST_DELAY_MS || AFTER_SERVICE_MS
  return TEST_DELAY_MS || Math.min(HOUR_MS * 2 ** (failures - 1), DAILY_MS)
}

/** Notes in Automations that the songs were brought up to date by themselves. */
function noteUpdate(): void {
  if (!getAutoUpdateSongs() || !mayRun('background', 'songUpdates')) return
  recordRun({
    type: 'background',
    automations: ['songUpdates'],
    cause: { kind: 'time' },
    result: { kind: 'done' },
  })
}

async function checkThenWait(): Promise<void> {
  let outcome: SongUpdatesOutcome = 'failed'
  try {
    outcome = await runInBackground()
    if (outcome === 'done') noteUpdate()
  } catch (error) {
    logger.error(`The song sources could not be checked: ${error}`)
  }
  failures = outcome === 'failed' ? failures + 1 : 0
  setTimeout(
    () => void checkThenWait(),
    outcome === 'done' ? DAILY_MS : retryDelay(outcome),
  )
}

/** Syncs one source now, turned on just before, or once the service is over; offline, the daily check does. */
export async function syncSourceInBackground(sourceId: string): Promise<void> {
  const outcome = await runInBackground([sourceId])
  if (outcome !== 'interrupted') return
  setTimeout(() => void syncSourceInBackground(sourceId), retryDelay(outcome))
}

/**
 * Checks the song sources a bit after start, then daily, in the background:
 * never while a service is live (it goes on where it stopped after), and
 * again after an hour, then ever more rarely, while they can't be reached.
 * Off when CHURCH_HUB_SONG_UPDATES_AT_START is "false" (the e2e server:
 * tests start the runs they need).
 */
export function startSongUpdates(): void {
  if (process.env.CHURCH_HUB_SONG_UPDATES_AT_START === 'false') return
  setTimeout(() => void checkThenWait(), TEST_DELAY_MS || START_DELAY_MS)
}
