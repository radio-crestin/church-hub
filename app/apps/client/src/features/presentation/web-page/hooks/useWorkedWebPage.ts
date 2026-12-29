import { useEffect } from 'react'

import { useWebPages } from './useWebPages'
import { useCanPresent } from '../../hooks/useCanPresent'
import { usePresentationState } from '../../hooks/usePresentationState'
import {
  followScreens,
  followWaiting,
  useWorkedWebPageId,
} from '../store/workedWebPage'
import type { WorkedWebPage } from '../types'

/**
 * The web page the control room's preview is for, or null: the one the
 * operator opened, else the one on the screens or on its way there. A page
 * taken off by hiding stays there, as it was left; other content put up in its
 * place takes the preview.
 */
export function useWorkedWebPage(): WorkedWebPage | null {
  const canPresent = useCanPresent()
  const { data: state } = usePresentationState()
  const { data } = useWebPages()
  const workedId = useWorkedWebPageId()
  const content = state?.temporaryContent
  const presentedId = content?.type === 'web_page' ? content.data.pageId : null
  const shownId = state?.isHidden ? null : presentedId
  const isOther = !!content && content.type !== 'web_page' && !state?.isHidden
  const waitingId = data?.pages.find(({ isWaiting }) => isWaiting)?.id

  // Also when a page is let go of: the preview goes back to the screens'.
  useEffect(
    () => followScreens({ presentedId, shownId, isOther }),
    [presentedId, shownId, isOther, workedId],
  )
  useEffect(() => {
    if (waitingId) followWaiting(waitingId)
  }, [waitingId])

  const page = data?.pages.find(({ id }) => id === workedId)
  if (!canPresent || !page) return null
  // As the live state says, so it is never late.
  return { ...page, isOnScreens: page.id === shownId }
}
