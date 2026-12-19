import { getPage } from './getPage'
import type { LiveSource, Page } from './types'
import { upsertPage } from './upsertPage'

/** Marks a saved page live: the app pushes these sources to it while it is on screen. */
export function startPageLive(id: string, sources: LiveSource[]): Page {
  const page = getPage(id)
  return upsertPage({
    ...page,
    live: { sources: [...new Set(sources)], startedAt: Date.now() },
    updatedAt: Date.now(),
  })
}
