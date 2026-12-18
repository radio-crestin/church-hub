import type { Page } from './types'

/** A page as tools list it: everything but its source and data. */
export function pageSummary(page: Page) {
  return {
    id: page.id,
    title: page.title,
    kind: page.kind,
    version: page.version,
    author: page.author,
    createdAt: page.createdAt,
    updatedAt: page.updatedAt,
    shownAt: page.shownAt,
    live: page.live,
    // What failed in the page as the app showed it: fix it and show it again (same id).
    errors: page.errors,
  }
}
