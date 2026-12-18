import { desc, eq } from 'drizzle-orm'

import { toPage } from './toPage'
import type { Page } from './types'
import { getDatabase } from '../../../db'
import { mixingPages } from '../../../db/schema/mixing-pages'

export interface PageQuery {
  /** Only the pages this agent made (its display name). */
  agent?: string
  limit?: number
}

/** Newest first. */
export function readPages(query: PageQuery = {}): Page[] {
  return getDatabase()
    .select()
    .from(mixingPages)
    .where(
      query.agent === undefined
        ? undefined
        : eq(mixingPages.agentName, query.agent),
    )
    .orderBy(desc(mixingPages.updatedAt))
    .limit(query.limit ?? 100)
    .all()
    .map(toPage)
}

export function readPage(id: string): Page | null {
  const row = getDatabase()
    .select()
    .from(mixingPages)
    .where(eq(mixingPages.id, id))
    .get()
  return row ? toPage(row) : null
}
