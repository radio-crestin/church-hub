import { AsyncLocalStorage } from 'node:async_hooks'
import { inArray } from 'drizzle-orm'

import { netChanges } from './log/netChanges'
import { getDatabase } from '../../../db'
import { mixingChanges } from '../../../db/schema'
import { emitMixingEvent } from '../mixingEvents'

const passing = new AsyncLocalStorage<Set<number>>()

/** Notes a change just logged, when it is made inside passingChanges. */
export function notePassing(id: number): void {
  passing.getStore()?.add(id)
}

/**
 * Runs work that sets something on the console only while it lasts (a listen's USB sends, its solo). Once each value is
 * back where it was, nothing has changed: its rows are marked `put_back`, so the log, a session's own changes and Undo
 * pass over them. What didn't all go back stays logged, to undo.
 */
export async function passingChanges<T>(run: () => Promise<T>): Promise<T> {
  const ids = new Set<number>()
  try {
    return await passing.run(ids, run)
  } finally {
    const made = [...ids]
    if (made.length > 0 && netChanges({ ids: made }).length === 0) {
      getDatabase()
        .update(mixingChanges)
        .set({ status: 'put_back' })
        .where(inArray(mixingChanges.id, made))
        .run()
      emitMixingEvent({ type: 'changes' })
    }
  }
}
