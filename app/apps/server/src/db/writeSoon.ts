import { AsyncLocalStorage } from 'node:async_hooks'

import { getRawDatabase } from './connection'
import { createLogger } from '../utils/logger'

const logger = createLogger('db')

/** How long a write waits, so quick changes of one row are one save. */
const SAVE_AFTER_MS = 30

/** How soon the writes try again, once the database was busy. */
const TRY_AGAIN_MS = 60

interface WaitingWrite {
  write: () => void
  onSaved?: () => void
}

const waiting = new Map<string, WaitingWrite>()
let timer: ReturnType<typeof setTimeout> | null = null

/**
 * Saves something nobody waits for (the slide on the projector, a count, a
 * last use) a moment later. Unlike any other write of the server's, it never
 * waits for the database: while another connection writes (a heavy job), it
 * tries again. A second write with the same `key` takes the first one's
 * place. It counts as made by whoever asked for it (actingUser). Pages that
 * show what it saves read it again only at `onSaved`: before, they would
 * read the old one.
 */
export function writeSoon(
  key: string,
  write: () => void,
  onSaved?: () => void,
): void {
  const asCaller = AsyncLocalStorage.snapshot()
  waiting.set(key, { write: () => asCaller(write), onSaved })
  timer ??= setTimeout(saveWaiting, SAVE_AFTER_MS)
}

/** Saves what still waits, now: the database is about to close. */
export function saveWaitingWrites(): void {
  if (timer) clearTimeout(timer)
  timer = null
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

function saveWaiting(): void {
  timer = null
  const db = getRawDatabase()
  const { timeout } = db.query('PRAGMA busy_timeout').get() as {
    timeout: number
  }
  let saved: WaitingWrite[] = []
  db.run('PRAGMA busy_timeout = 0')
  try {
    saved = saveAll()
  } catch (error) {
    if (!isBusy(error)) logger.error(`Could not save, tried again: ${error}`)
    timer = setTimeout(saveWaiting, isBusy(error) ? TRY_AGAIN_MS : 5000)
  } finally {
    db.run(`PRAGMA busy_timeout = ${timeout}`)
  }
  tell(saved)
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
