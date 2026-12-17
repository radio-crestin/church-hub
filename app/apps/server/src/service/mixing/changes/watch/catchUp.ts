import { and, gte, ne } from 'drizzle-orm'

import { getDatabase } from '../../../../db'
import { mixingChanges } from '../../../../db/schema'
import { mixingLogger } from '../../logger'
import { diffLines } from '../../scenes/diffLines'
import { logWhileAway } from '../../scenes/logWhileAway'
import {
  type ConsoleScene,
  readConsoleScene,
} from '../../scenes/readConsoleScene'
import { sharedConsoleScene } from '../../scenes/sharedConsoleScene'
import { mixValueKey } from '../mixValueKey'

let baseline: (ConsoleScene & { at: number }) | null = null
let queue: Promise<void> = Promise.resolve()

/** One at a time, in order: a quick stop-start mustn't diff against a half-read scene. */
function queued(step: () => Promise<void>): Promise<void> {
  queue = queue.then(step).catch((error) => {
    mixingLogger.warn('Watching the console failed', { error: String(error) })
  })
  return queue
}

/** Parameters Church Hub itself wrote since then: theirs aren't the console's own changes. */
function writtenSince(at: number): Set<string> {
  const rows = getDatabase()
    .select({ paramKey: mixingChanges.paramKey })
    .from(mixingChanges)
    .where(
      and(
        gte(mixingChanges.createdAt, new Date(at)),
        ne(mixingChanges.source, 'console'),
      ),
    )
    .all()
  return new Set(rows.map((row) => row.paramKey))
}

/** Nobody watches from now on: remembers the scene, to log what changes until someone does. */
export function keepBaseline(): Promise<void> {
  return queued(async () => {
    baseline = null
    try {
      // As the console connects, the connect backup's read serves here too.
      baseline = { ...(await sharedConsoleScene()), at: Date.now() }
    } catch (error) {
      // No console: what it does meanwhile is the connect backup's to find.
      mixingLogger.debug('No baseline to watch from', { error: String(error) })
    }
  })
}

/** Someone watches again: logs what changed on the console meanwhile as its own changes. */
export function catchUp(): Promise<void> {
  return queued(async () => {
    const from = baseline
    baseline = null
    if (!from) return
    const now = await readConsoleScene().catch((error) => {
      mixingLogger.warn('Catching up with the console failed', {
        error: String(error),
      })
      return null
    })
    if (
      !now ||
      now.consoleId !== from.consoleId ||
      now.family !== from.family
    ) {
      return
    }
    const ours = writtenSince(from.at)
    logWhileAway(
      diffLines(from.lines, now.lines, now.family).filter(
        (entry) => !ours.has(mixValueKey(entry.target, entry.param)),
      ),
    )
  })
}
