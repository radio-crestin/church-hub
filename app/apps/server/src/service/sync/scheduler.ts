import { runSyncCycle } from './runSyncCycle'
import { getSyncConfig } from './syncConfigStore'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { retryDelay } from '../backend'

const logger = createLogger('sync')

/**
 * How often the scheduler wakes to decide whether a sync cycle is due:
 * often, so an edit reaches the church's other devices within a second or
 * two (T-3044). Each wake reads one row and counts the queue.
 */
const CHECK_INTERVAL_MS = 1000

/**
 * Local edits are pushed once the user has been idle this long: a Drive
 * upload rewrites the whole library, a cloud write sends only the diff, so
 * the cloud publishes edits almost as they happen (queued_at counts whole
 * seconds: 1 is the next second).
 */
const DEBOUNCE_SECONDS = { drive: 15, cloud: 1 } as const

/**
 * The cloud polls head.json this often: a GET from the bucket, a 304 when
 * nothing changed. Drive polls every `pollIntervalMinutes`.
 */
const CLOUD_POLL_SECONDS = 30

/** Delay before the on-startup sync, letting the app finish booting first. */
const STARTUP_DELAY_MS = 10 * 1000

/**
 * After failed cycles, wait 15 s, 30 s, 1 min … at most 5 min before trying
 * again: a backend that is down is asked less and less, and one that comes
 * back is noticed within minutes.
 */
const RETRY_BACKOFF = { firstMs: 15 * 1000, maxMs: 5 * 60 * 1000 }

let timer: ReturnType<typeof setInterval> | null = null
let retryAt = 0
let failuresInARow = 0
let cycleInFlight = false
let startupTimer: ReturnType<typeof setTimeout> | null = null

/** When the scheduler tries again after a failed cycle; null when none failed. */
export function nextSyncRetryAt(): number | null {
  return failuresInARow > 0 ? retryAt : null
}

/**
 * Runs a cycle and keeps the backoff: longer after each failure in a row.
 * One at a time, so a cycle hanging on a backend that never answers holds
 * back the next instead of being counted as a success skipped.
 */
async function runCycleWithBackoff(): Promise<void> {
  if (cycleInFlight) return
  cycleInFlight = true
  const result = await runSyncCycle().finally(() => {
    cycleInFlight = false
  })
  console.log('[T279]', 'scheduled cycle', JSON.stringify(result)) // DEBUG-T279
  if (result.success) {
    failuresInARow = 0
    return
  }
  if (result.skipped) return
  failuresInARow++
  retryAt = Date.now() + retryDelay(failuresInARow, RETRY_BACKOFF)
  logger.debug(
    `Sync cycle failed (${result.error}); next try in ${Math.round((retryAt - Date.now()) / 1000)} s`,
  )
}

/**
 * Runs a sync cycle when one is due: local edits are pending (and the burst of
 * editing has settled), or the poll interval elapsed since the last sync (to
 * pick up changes made on other devices). No-op while sync is disabled.
 */
export async function runScheduledSyncIfDue(): Promise<void> {
  const config = await getSyncConfig()
  if (!config.syncEnabled) return

  const db = getRawDatabase()
  const pending = db
    .query<{ count: number; newest: number | null }, []>(
      'SELECT COUNT(*) AS count, MAX(queued_at) AS newest FROM sync_pending',
    )
    .get()

  const nowSeconds = Math.floor(Date.now() / 1000)
  const hasSettledEdits =
    (pending?.count ?? 0) > 0 &&
    (pending?.newest ?? 0) <= nowSeconds - DEBOUNCE_SECONDS[config.transport]
  const pollIntervalMs =
    config.transport === 'cloud'
      ? CLOUD_POLL_SECONDS * 1000
      : config.pollIntervalMinutes * 60 * 1000
  const pollDue = Date.now() - (config.lastSyncAt ?? 0) > pollIntervalMs

  if (!hasSettledEdits && !pollDue) return
  if (Date.now() < retryAt) return

  await runCycleWithBackoff()
}

/**
 * Starts the periodic sync scheduler and queues an initial sync shortly after
 * startup (the "import changes made elsewhere when I open the app" moment).
 * Idempotent — calling twice keeps a single timer.
 */
export function startSyncScheduler(): void {
  if (timer) return
  timer = setInterval(() => {
    void runScheduledSyncIfDue()
  }, CHECK_INTERVAL_MS)
  timer.unref?.()

  startupTimer = setTimeout(() => {
    void (async () => {
      const config = await getSyncConfig()
      if (config.syncEnabled) await runCycleWithBackoff()
    })()
  }, STARTUP_DELAY_MS)
  startupTimer.unref?.()

  logger.info('Sync scheduler started')
}

/** Stops the scheduler (used in tests / shutdown). */
export function stopSyncScheduler(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = null
  }
}
