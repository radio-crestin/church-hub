import { cleanTopic } from './cleanTopic'
import type { MemoryTarget, RowInput } from './types'
import { getDatabase } from '../../../db'
import { mixingMemoryRows } from '../../../db/schema/mixing-memory'

/** Saves a row (a new one without its id); returns its id. */
export function upsertMemoryRow(target: MemoryTarget, row: RowInput): number {
  const now = new Date()
  const values = {
    scope: target.scope,
    scopeKey: target.key,
    section: row.section,
    position: row.position,
    date: row.date,
    topic: cleanTopic(row.topic),
    text: row.text,
    author: row.author,
    agentName: row.author === 'agent' ? row.agent : null,
    editedOn: row.editedOn,
    updatedAt: now,
  }
  return getDatabase()
    .insert(mixingMemoryRows)
    .values({ ...values, id: row.id, createdAt: now })
    .onConflictDoUpdate({ target: mixingMemoryRows.id, set: values })
    .returning({ id: mixingMemoryRows.id })
    .get().id
}
