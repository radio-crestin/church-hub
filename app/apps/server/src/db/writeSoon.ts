import { AsyncLocalStorage } from 'node:async_hooks'

import { getRawDatabase, isDatabaseOpen } from './connection'
import { saveInTurn } from './writeTurns'
import { createLogger } from '../utils/logger'

const logger = createLogger('db')

/** How long a write waits, so quick changes of one row are one save. */
const SAVE_AFTER_MS = 30

/** How soon the writes try again, once the database was busy or closed. */
const TRY_AGAIN_MS = 60

interface WaitingWrite {
  write: () => void
  onSaved?: () => void
}

const waiting = new Map<string, WaitingWrite>()
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Saves something nobody waits for (a count, a last use) a moment later, or
 * right after the piece a heavy job writes then (writeTurns). Unlike any other
 * write of the server's, it never waits for the database: should another
 * connection write all the same, it tries again.
 * A second write with the same `key` takes the first one's place. It counts
 * as made by whoever asked for it (actingUser). Pages that show what it saves
 * read it again only at `onSaved`: before, they would read the old one.
 */
export function writeSoon(
  key: string,
  write: () => void,
  onSaved?: () => void,
): void {
  const asCaller = AsyncLocalStorage.snapshot()
  waiting.set(key, { write: () => asCaller(write), onSaved })
  timer ??= setTimeout(saveInOurTurn, SAVE_AFTER_MS)
}

/**
 * Saves what waits just before the request under way is answered: a crash
 * after the answer finds the slide on the screens. While a heavy job writes,
 * the answer goes first, and the save right after that piece.
 */
export function saveBeforeAnswer(): void {
  // Not now: what else the request changes is one save with it.
  queueMicrotask(saveInOurTurn)
}

/** Saves what still waits, now: the database is about to close. */
export function saveWaitingWrites(): void {
  if (waiting.size > 0) tell(saveAll())
}

function saveAll(): WaitingWrite[] {
  getRawDatabase().transaction(runWaiting).immediate()
  const saved = [...waiting.values()]
  waiting.clear()
  return saved
}

/** Once all is saved: `onSaved` may read it, or save something more. */
function tell(saved: WaitingWrite[]): void {
  for (const { onSaved } of saved) onSaved?.()
}

function saveInOurTurn(): void {
  void saveInTurn(saveWaiting)
}

function saveWaiting(): void {
  if (timer) clearTimeout(timer)
  timer = null
  // Saved meanwhile (saveBeforeAnswer, saveWaitingWrites).
  if (waiting.size === 0) return
  let saved: WaitingWrite[] = []
  try {
    saved = withoutWaiting(saveAll)
  } catch (error) {
    const isFreeSoon = isBusy(error) || !isDatabaseOpen()
    if (!isFreeSoon) logger.error(`Could not save, tried again: ${error}`)
    timer = setTimeout(saveInOurTurn, isFreeSoon ? TRY_AGAIN_MS : 5000)
  }
  tell(saved)
}

/** While `save` runs, a busy database is an error at once, never a wait. */
function withoutWaiting<T>(save: () => T): T {
  const db = getRawDatabase()
  const { timeout } = db.query('PRAGMA busy_timeout').get() as {
    timeout: number
  }
  db.run('PRAGMA busy_timeout = 0')
  try {
    return save()
  } finally {
    db.run(`PRAGMA busy_timeout = ${timeout}`)
  }
}

/** One write that can't be saved never keeps the others from it. */
function runWaiting(): void {
  for (const [key, { write }] of waiting) {
    try {
      write()
    } catch (error) {
      if (isBusy(error)) throw error
      logger.error(`Could not save ${key}: ${error}`)
    }
  }
}

const isBusy = (error: unknown) =>
  /^SQLITE_BUSY/.test(String((error as { code?: unknown })?.code))
