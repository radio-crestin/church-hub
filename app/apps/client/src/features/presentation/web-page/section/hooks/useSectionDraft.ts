import { useState } from 'react'

import { useWebPageActions } from '../../hooks/useWebPageActions'
import { decideWhenToShow } from '../../store/workedWebPage'
import type { WebPageSection, WorkedWebPage } from '../../types'
import { smallestSection } from '../utils/smallestSection'

/** The operator choosing the part of a page the screens show. */
export interface SectionDraft {
  isSelecting: boolean
  /** As drawn so far; null: nothing yet. */
  section: WebPageSection | null
  smallest: number
  /** What the operator is told to do next. */
  hint: 'draw' | 'adjust' | 'smallest'
  isSaving: boolean
  start: () => void
  draw: (section: WebPageSection) => void
  cancel: () => void
  /** Only now do the screens get it, if they show the page. */
  use: () => void
  /** The whole page again. */
  clear: () => void
  /** Uses what is drawn, or leaves the tool when nothing is, then does `next`. */
  settle: (next: () => void) => void
}

/**
 * The section the operator draws on a page's preview, theirs alone until they
 * use it: nothing goes on the screens, or changes there, while they draw.
 */
export function useSectionDraft(
  page: WorkedWebPage,
  screenWidth: number,
): SectionDraft {
  const { id } = page
  const { act } = useWebPageActions()
  const [draft, setDraft] = useState<{
    pageId: string
    section: WebPageSection | null
  } | null>(null)
  const isSelecting = draft?.pageId === id && page.status === 'ready'
  const section = isSelecting ? draft.section : null
  const smallest = smallestSection(screenWidth, page.zoom)
  const cancel = () => setDraft(null)
  const save = (chosen: WebPageSection | null, next?: () => void) =>
    act.mutate(
      { id, action: 'section', section: chosen },
      {
        onSuccess: () => {
          cancel()
          next?.()
        },
      },
    )
  return {
    isSelecting,
    section,
    smallest,
    hint: hintFor(section, smallest),
    isSaving: act.isPending,
    start: () => {
      if (page.isUndecided) decideWhenToShow()
      setDraft({ pageId: id, section: page.section })
    },
    draw: (drawn) => setDraft({ pageId: id, section: drawn }),
    cancel,
    use: () => {
      if (section && !act.isPending) save(section)
    },
    clear: () => save(null),
    settle: (next) => {
      if (section) return save(section, next)
      cancel()
      next()
    },
  }
}

/** A frame that no longer follows the hand says why. */
function hintFor(section: WebPageSection | null, smallest: number) {
  if (!section) return 'draw'
  const longer = Math.max(section.width, section.height)
  return longer > smallest + 0.001 ? 'adjust' : 'smallest'
}
