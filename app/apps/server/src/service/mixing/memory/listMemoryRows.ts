import { and, asc, eq } from 'drizzle-orm'

import { formatRow } from './formatRow'
import { ROW_SECTIONS } from './memoryText'
import type { MemoryRow, MemoryTarget, RowSection } from './types'
import { getDatabase } from '../../../db'
import { mixingMemoryRows } from '../../../db/schema/mixing-memory'

/** A memory's rows: Pinned, Observations, then History, each oldest first. */
export function listMemoryRows(target: MemoryTarget): MemoryRow[] {
  const rows = getDatabase()
    .select()
    .from(mixingMemoryRows)
    .where(
      and(
        eq(mixingMemoryRows.scope, target.scope),
        eq(mixingMemoryRows.scopeKey, target.key),
      ),
    )
    .orderBy(asc(mixingMemoryRows.position), asc(mixingMemoryRows.id))
    .all()
    .map((row): MemoryRow => {
      const parts = {
        section: row.section as RowSection,
        position: row.position,
        date: row.date,
        topic: row.topic,
        text: row.text,
        author: row.author as MemoryRow['author'],
        agent: row.agentName,
        editedOn: row.editedOn,
      }
      return {
        id: row.id,
        ...parts,
        line: formatRow(parts),
        createdAt: row.createdAt.getTime(),
        updatedAt: row.updatedAt.getTime(),
      }
    })
  return ROW_SECTIONS.flatMap((section) =>
    rows.filter((row) => row.section === section),
  )
}
