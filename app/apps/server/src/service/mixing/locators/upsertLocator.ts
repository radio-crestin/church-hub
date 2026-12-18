import { eq } from 'drizzle-orm'

import type { MixLocator } from './types'
import { getDatabase } from '../../../db'
import { mixingLocators } from '../../../db/schema'
import { MixingNotFoundError } from '../console/mixingErrors'
import { emitMixingEvent } from '../mixingEvents'

/**
 * Marks a moment (now when `at` is omitted), or renames or moves locator
 * `id`; throws MixingNotFoundError for an id there isn't.
 */
export function upsertLocator(input: {
  id?: number
  name?: string
  at?: number
}): MixLocator {
  const db = getDatabase()
  const set = {
    ...(input.name !== undefined && { name: input.name.trim() }),
    ...(input.at !== undefined && { at: new Date(input.at) }),
  }
  const row =
    input.id === undefined
      ? db
          .insert(mixingLocators)
          .values({
            name: input.name?.trim() ?? '',
            at: new Date(input.at ?? Date.now()),
            createdAt: new Date(),
          })
          .returning()
          .get()
      : db
          .update(mixingLocators)
          .set(set)
          .where(eq(mixingLocators.id, input.id))
          .returning()
          .get()
  if (!row) throw new MixingNotFoundError('No such locator')
  emitMixingEvent({ type: 'locators' })
  return { id: row.id, name: row.name, at: row.at.getTime() }
}
