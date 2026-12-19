import { newPageId } from './newPageId'
import { readPage } from './readPages'
import { renderPage } from './renderPage'
import type { Page, PageAuthor, PageSource } from './types'
import { PAGE_ID } from './types'
import { upsertPage } from './upsertPage'
import { MixingInputError } from '../console/mixingErrors'

export interface SaveOptions {
  /** Update this page; a new page under this id when there is none yet. */
  id?: string
  author: PageAuthor
  /** An agent asks the app to show it now (page_show). */
  shown: boolean
}

/**
 * Creates a page, or updates one in place: a new version, its errors
 * cleared; its author, live sources and creation kept. Rendered first, so a
 * page that doesn't compile replaces nothing.
 */
export function savePage(source: PageSource, options: SaveOptions): Page {
  renderPage(source)
  if (options.id !== undefined && !PAGE_ID.test(options.id)) {
    throw new MixingInputError(
      `Not a page id: "${options.id}" (lowercase letters, digits and dashes).`,
    )
  }
  const id = options.id ?? newPageId(source.title)
  const before = readPage(id)
  const now = Date.now()
  return upsertPage({
    ...source,
    id,
    version: (before?.version ?? 0) + 1,
    errors: [],
    live: before?.live ?? null,
    author: before?.author ?? options.author,
    shownAt: options.shown ? now : (before?.shownAt ?? null),
    createdAt: before?.createdAt ?? now,
    updatedAt: now,
  })
}
