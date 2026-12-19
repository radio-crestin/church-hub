import { useSyncExternalStore } from 'react'

import { isTauri } from '~/utils/isTauri'
import { createLogger } from '~/utils/logger'
import { markUnreadCountingPage } from '../service/unreadCountingPages'
import { pageIdFromWebviewLabel } from '../utils/pageIdFromWebviewLabel'
import { unreadCountFromTitle } from '../utils/unreadCountFromTitle'

const logger = createLogger('app:sidebar')

/** Sent by the desktop shell when a page's title changes (page_title.rs). */
const PAGE_TITLE_EVENT = 'custom-page-title'

interface PageTitle {
  label: string
  title: string
}

/** Unread count by sidebar page id, from each page's title. */
type UnreadCounts = Readonly<Record<string, string>>

let counts: UnreadCounts = {}
const subscribers = new Set<() => void>()
let listening = false

function setPageTitle({ label, title }: PageTitle): void {
  const pageId = pageIdFromWebviewLabel(label)
  if (!pageId) return
  const count = unreadCountFromTitle(title)
  if (count) markUnreadCountingPage(pageId)
  if ((counts[pageId] ?? null) === count) return

  const { [pageId]: _previous, ...others } = counts
  counts = count ? { ...others, [pageId]: count } : others
  for (const notify of subscribers) notify()
}

/** Listens for the whole session: pages keep running while hidden. */
function listenToPageTitles(): void {
  if (listening || !isTauri()) return
  listening = true
  import('@tauri-apps/api/event')
    .then(({ listen }) =>
      listen<PageTitle>(PAGE_TITLE_EVENT, ({ payload }) =>
        setPageTitle(payload),
      ),
    )
    .catch((error: unknown) => {
      listening = false
      logger.error('Failed to listen to page titles:', error)
    })
}

function subscribe(notify: () => void): () => void {
  listenToPageTitles()
  subscribers.add(notify)
  return () => subscribers.delete(notify)
}

/**
 * The unread count each sidebar page shows in its title ("(3) WhatsApp"),
 * inside the app or in a window of its own, kept up to date while it runs.
 */
export function usePageUnreadCounts(): UnreadCounts {
  return useSyncExternalStore(subscribe, () => counts)
}
