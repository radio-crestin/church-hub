import { getCloudIdentity } from './cloud/cloudIdentityStore'
import { readAgain } from './cloud/round/readAgain'
import { runSyncCycle } from './runSyncCycle'
import { getSyncConfig, upsertSyncConfig } from './syncConfigStore'
import { UPDATE_REQUIRED } from './syncFormat'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { retryDelay } from '../backend'

const logger = createLogger('sync')

/**
 * The scheduler sleeps until a cycle is due (the edits settled, the poll, the
 * retry) and wakes early for a request that may have written (noteLocalWrite).
 * Edits made outside a request (the song-updates worker, a WebSocket
 * message) are seen at most this late.
 */
const LONGEST_SLEEP_MS = 30 * 1000

/** A write is looked at once its second has passed (queued_at counts seconds). */
const AFTER_WRITE_MS = 1100

/** Between two checks, so a cycle that leaves its poll due never spins. */
const SHORTEST_SLEEP_MS = 1000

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

let timer: ReturnType<typeof setTimeout> | null = null
let timerAt = 0
let running = false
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
 * When the next sync cycle is due: local edits are pending (and the burst of
 * editing has settled), or the poll interval elapsed since the last sync (to
 * pick up changes made on other devices); never before a retry's time. Null
 * while sync is disabled.
 */
async function nextSyncDueAt(): Promise<number | null> {
  const config = await getSyncConfig()
  if (!config.syncEnabled) return null

  const db = getRawDatabase()
  const pending = db
    .query<{ count: number; newest: number | null }, []>(
      'SELECT COUNT(*) AS count, MAX(queued_at) AS newest FROM sync_pending',
    )
    .get()

  // Edits that wait for a service to end are no reason to ask every second.
  const identity =
    config.transport === 'cloud' ? await getCloudIdentity() : null
  const sendsLater = identity !== null && readAgain(identity) === 'later'
  const editsDueAt =
    (pending?.count ?? 0) > 0 && !sendsLater
      ? ((pending?.newest ?? 0) + DEBOUNCE_SECONDS[config.transport]) * 1000
      : Number.POSITIVE_INFINITY
  const pollIntervalMs =
    config.transport === 'cloud'
      ? CLOUD_POLL_SECONDS * 1000
      : config.pollIntervalMinutes * 60 * 1000
  const pollDueAt = (config.lastSyncAt ?? 0) + pollIntervalMs + 1
  return Math.max(Math.min(editsDueAt, pollDueAt), retryAt)
}

/** Wakes the scheduler at `at`, unless it already wakes sooner. */
function wakeAt(at: number): void {
  if (!running) return
  if (timer && timerAt <= at) return
  if (timer) clearTimeout(timer)
  timerAt = at
  timer = setTimeout(
    () => {
      timer = null
      void checkSync()
    },
    Math.max(0, at - Date.now()),
  )
  timer.unref?.()
}

/** Runs a cycle when one is due, then sleeps until the next one is. */
async function checkSync(): Promise<void> {
  const dueAt = await nextSyncDueAt()
  if (dueAt === null) return // disabled: a request enabling it wakes it
  if (Date.now() >= dueAt) await runCycleWithBackoff()
  const nextAt = (await nextSyncDueAt()) ?? Number.POSITIVE_INFINITY
  const now = Date.now()
  wakeAt(
    Math.min(Math.max(nextAt, now + SHORTEST_SLEEP_MS), now + LONGEST_SLEEP_MS),
  )
}

/**
 * A request that may have written something synced has answered: the
 * scheduler looks a moment later, so an edit reaches the church's other
 * devices within a second or two (T-3044).
 */
export function noteLocalWrite(): void {
  wakeAt(Date.now() + AFTER_WRITE_MS)
}

/** The app may have been updated since: its first cycle says how it stands. */
async function forgetUpdateRequired(): Promise<void> {
  const { lastError } = await getSyncConfig()
  if (lastError === UPDATE_REQUIRED) await upsertSyncConfig({ lastError: null })
}

/**
 * Starts the sync scheduler with an initial sync shortly after startup (the
 * "import changes made elsewhere when I open the app" moment). Idempotent —
 * calling twice keeps a single timer.
 */
export function startSyncScheduler(): void {
  if (running) return
  running = true
  void forgetUpdateRequired()

  startupTimer = setTimeout(() => {
    void (async () => {
      const config = await getSyncConfig()
      if (config.syncEnabled) await runCycleWithBackoff()
      await checkSync()
    })()
  }, STARTUP_DELAY_MS)
  startupTimer.unref?.()

  logger.info('Sync scheduler started')
}

/** Stops the scheduler (used in tests / shutdown). */
export function stopSyncScheduler(): void {
  running = false
  if (timer) {
    clearTimeout(timer)
    timer = null
  }
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = null
  }
}
