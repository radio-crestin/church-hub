import { eq } from 'drizzle-orm'

import { emitLocatorChange } from './emitLocatorChange'
import { recordingMomentNow } from './recordingMomentNow'
import { toLocator } from './toLocator'
import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'

/**
 * Marks a moment (now when `at` is omitted, and then in the recording running
 * now too), or changes what is given of locator `id`; throws
 * MixingNotFoundError for an id there isn't.
 */
export function upsertLocator(input: {
  id?: number
  name?: string
  at?: number
  note?: string
  recordingId?: string | null
  recordingAtMs?: number | null
}): MixLocator {
  const db = getDatabase()
  const { id, name, at, note, recordingId, recordingAtMs } = input
  const row =
    id === undefined
      ? db
          .insert(mixingLocators)
          .values({
            name: name?.trim() ?? '',
            at: new Date(at ?? Date.now()),
            note: note?.trim() ?? '',
            ...(at === undefined && recordingMomentNow()),
            createdAt: new Date(),
          })
          .returning()
          .get()
      : db
          .update(mixingLocators)
          .set({
            name: name?.trim(),
            at: at === undefined ? undefined : new Date(at),
            note: note?.trim(),
            recordingId,
            recordingAtMs,
          })
          .where(eq(mixingLocators.id, id))
          .returning()
          .get()
  if (!row) throw new MixingNotFoundError('No such locator')
  emitLocatorChange(row)
  return toLocator(row)
}
