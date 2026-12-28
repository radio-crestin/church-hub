import { useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'

import { useOpenSongsSection } from '~/features/songs/hooks/useOpenSongsSection'
import { openAsLeft } from '../service/openAsLeft'

/**
 * What pressing a page of the navigation (sidebar, phone tab, its shortcut)
 * does: from another page, the page comes back as it was left. The returned
 * function says whether it took the navigation over, so the caller drops its
 * own plain link. Bible and Programs reopen the chapter or program last open
 * there also then: opened bare, their routes do it.
 */
export function useOpenSection() {
  const router = useRouter()
  const openSongsSection = useOpenSongsSection()

  return useCallback(
    (section: string): boolean =>
      section === '/songs'
        ? openSongsSection(router.latestLocation.pathname)
        : openAsLeft(router, section),
    [openSongsSection, router],
  )
}
