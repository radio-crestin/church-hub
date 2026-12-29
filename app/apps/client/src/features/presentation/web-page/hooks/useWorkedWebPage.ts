import { useEffect, useRef } from 'react'

import { useWebPages } from './useWebPages'
import { useCanPresent } from '../../hooks/useCanPresent'
import { usePresentationState } from '../../hooks/usePresentationState'
import { useWorkedWebPageId, workOnWebPage } from '../store/workedWebPage'
import type { OpenWebPage } from '../types'

/**
 * The web page the control room's preview is for, or null: the one on the
 * screens, else the one the operator opened. A page taken off by hiding stays
 * there, as it was left; other content put up in its place takes the preview.
 */
export function useWorkedWebPage(): OpenWebPage | null {
  const canPresent = useCanPresent()
  const { data: state } = usePresentationState()
  const { data } = useWebPages()
  const workedId = useWorkedWebPageId()
  const content = state?.temporaryContent
  const presentedId = content?.type === 'web_page' ? content.data.pageId : null
  const isOther = !!content && content.type !== 'web_page' && !state?.isHidden

  const wasPresented = useRef<string | null>(null)
  useEffect(() => {
    if (presentedId && !state?.isHidden) workOnWebPage(presentedId)
    else if (isOther && wasPresented.current === workedId) workOnWebPage(null)
    wasPresented.current = presentedId
  }, [presentedId, isOther, state?.isHidden, workedId])

  if (!canPresent) return null
  return data?.pages.find(({ id }) => id === workedId) ?? null
}
