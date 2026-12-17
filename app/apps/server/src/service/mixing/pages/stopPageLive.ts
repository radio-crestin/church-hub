import { getPage } from './getPage'
import type { Page } from './types'
import { upsertPage } from './upsertPage'
import { MixingInputError } from '../console/mixingErrors'

/** The app stops pushing live sources to the page; it stays listed. */
export function stopPageLive(id: string): Page {
  const page = getPage(id)
  if (!page.live) throw new MixingInputError(`"${id}" is not a live page.`)
  const now = Date.now()
  return upsertPage({
    ...page,
    live: { ...page.live, stoppedAt: now },
    updatedAt: now,
  })
}
