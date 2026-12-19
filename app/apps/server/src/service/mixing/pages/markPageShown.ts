import { getPage } from './getPage'
import type { Page } from './types'
import { upsertPage } from './upsertPage'

/** An agent asks the app to show this page now (page_open). */
export function markPageShown(id: string): Page {
  return upsertPage({ ...getPage(id), shownAt: Date.now() })
}
