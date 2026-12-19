import type { Page } from './types'
import { getDatabase } from '../../../db'
import { mixingPages } from '../../../db/schema/mixing-pages'
import { emitMixingEvent } from '../mixingEvents'

/** Stores the page as given, and tells the app it changed. */
export function upsertPage(page: Page): Page {
  const row = {
    title: page.title,
    kind: page.kind,
    source: page.source,
    data: page.data === null ? null : JSON.stringify(page.data),
    kit: page.kit,
    version: page.version,
    errors: JSON.stringify(page.errors),
    live: page.live === null ? null : JSON.stringify(page.live),
    authorKind: page.author.kind,
    agentName: page.author.agent,
    shownAt: page.shownAt === null ? null : new Date(page.shownAt),
    createdAt: new Date(page.createdAt),
    updatedAt: new Date(page.updatedAt),
  }
  getDatabase()
    .insert(mixingPages)
    .values({ ...row, id: page.id })
    .onConflictDoUpdate({ target: mixingPages.id, set: row })
    .run()
  emitMixingEvent({ type: 'pages', targets: [page.id] })
  return page
}
