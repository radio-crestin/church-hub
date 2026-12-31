import { useWebPageActions } from './useWebPageActions'
import { useWebPages } from './useWebPages'
import { useCanPresent } from '../../hooks/useCanPresent'
import { usePresentationState } from '../../hooks/usePresentationState'
import {
  typeAddressOf,
  useWorkedWebPageId,
  workOnWebPage,
} from '../store/workedWebPage'

interface QuickWebPage {
  /** The page left open for later, by its name; null: a new one opens. */
  waitingTitle: string | null
  isOpening: boolean
  open: () => void
}

/**
 * The control room's own page, for no presentation: opened by a button, it
 * waits as it was left until it is needed, and the button brings it back. The
 * one on the screens stays there, and a new one opens. Null: nobody here can
 * open one.
 */
export function useQuickWebPage(): QuickWebPage | null {
  const canPresent = useCanPresent()
  const { data } = useWebPages()
  const { data: state } = usePresentationState()
  const workedId = useWorkedWebPageId()
  const { openQuick } = useWebPageActions()
  if (!canPresent || !data?.isAvailable) return null

  const content = state?.isHidden ? null : state?.temporaryContent
  const shownId = content?.type === 'web_page' ? content.data.pageId : null
  const left = data.pages.find(({ id, isQuick }) => isQuick && id !== shownId)
  const waiting = left && left.id !== workedId ? left : null
  return {
    waitingTitle: waiting?.title ?? null,
    isOpening: openQuick.isPending,
    open: () => {
      if (waiting) workOnWebPage(waiting.id)
      else if (left) typeAddressOf(left.id)
      else openQuick.mutate()
    },
  }
}
