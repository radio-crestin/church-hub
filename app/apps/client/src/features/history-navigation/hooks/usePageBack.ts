import { useRouter } from '@tanstack/react-router'
import { useCallback } from 'react'

import { usePageBefore } from './usePageBefore'
import { usePageName } from './usePageName'

interface PageBack {
  /** The page it leads to, by name; undefined when that one has none. */
  destination: string | undefined
  goBack: () => void
}

/**
 * A page's own way back: the page before it, as the phone's back, the mouse's
 * and Alt+← go. Where the app opened on this page (a link, a fresh start)
 * nothing is before it, and it leads to `parent`.
 */
export function usePageBack(parent: {
  name: string
  open: () => void
}): PageBack {
  const router = useRouter()
  const before = usePageBefore()
  const nameBefore = usePageName(before)
  const { name, open } = parent
  const goBack = useCallback(() => {
    if (before) router.history.back()
    else open()
  }, [before, router, open])
  return { destination: before ? nameBefore : name, goBack }
}
