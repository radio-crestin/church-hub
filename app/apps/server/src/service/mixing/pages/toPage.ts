import type { Page, PageError, PageKind, PageLive } from './types'
import type { mixingPages } from '../../../db/schema/mixing-pages'

/** A stored row as the page it is. */
export function toPage(row: typeof mixingPages.$inferSelect): Page {
  return {
    id: row.id,
    title: row.title,
    kind: row.kind as PageKind,
    source: row.source,
    data: row.data === null ? null : (JSON.parse(row.data) as unknown),
    kit: row.kit,
    version: row.version,
    errors: JSON.parse(row.errors) as PageError[],
    live: row.live === null ? null : (JSON.parse(row.live) as PageLive),
    author: {
      kind: row.authorKind as Page['author']['kind'],
      agent: row.agentName,
    },
    shownAt: row.shownAt?.getTime() ?? null,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  }
}
