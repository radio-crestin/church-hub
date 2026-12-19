import { getPage } from './getPage'
import { MAX_PAGE_ERRORS, type Page } from './types'
import { upsertPage } from './upsertPage'

/**
 * What failed in the page as the app showed it, for the agent that made it
 * (page_list, page_read): the last 5, the same one once per version.
 */
export function recordPageError(id: string, message: string): Page {
  const page = getPage(id)
  const text = message.slice(0, 2000)
  const known = page.errors.some(
    (error) => error.message === text && error.version === page.version,
  )
  if (known) return page
  const error = { at: Date.now(), version: page.version, message: text }
  return upsertPage({
    ...page,
    errors: [...page.errors, error].slice(-MAX_PAGE_ERRORS),
  })
}
