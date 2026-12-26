import { Eraser, Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ContentTypeButton } from './ContentTypeButton'
import { LivePreview } from './LivePreview'
import { PreviewScreenPicker } from './PreviewScreenPicker'
import { useCanPresent } from '../hooks/useCanPresent'
import { usePresentationState } from '../hooks/usePresentationState'
import {
  useClearSlideHighlights,
  useSlideHighlights,
} from '../hooks/useSlideHighlights'
import type { TemporaryContent } from '../types'

interface PhoneStageProps {
  testId: string
  /** The page's own switches before the screen button (the song's Preview mode and chords). */
  headerActions?: ReactNode
  /** Staged content shown in the preview while not yet projected. */
  previewContent?: TemporaryContent | null
  hideBackground?: boolean
  /** Leave the screen's clock out of the preview (the song page). */
  hideClock?: boolean
}

/**
 * A page's preview on a phone, pinned at the top while the page scrolls under
 * it (see WorkspaceTabs). Once the page scrolls it shrinks to a thumbnail
 * with its header beside it, so it never leaves the screen. Previous, hide and
 * next sit at the bottom instead (PhoneSlideControls).
 */
export function PhoneStage({
  testId,
  headerActions,
  previewContent,
  hideBackground,
  hideClock,
}: PhoneStageProps) {
  const { t } = useTranslation('bible')
  const { data: state } = usePresentationState()
  const { data: highlights } = useSlideHighlights()
  const clearHighlights = useClearSlideHighlights()
  const canPresent = useCanPresent()

  const content = state?.temporaryContent

  return (
    <div
      data-testid={testId}
      className="bg-panel rounded-xl border border-line overflow-hidden group-data-[stuck=true]/pinned:flex group-data-[stuck=true]/pinned:flex-row-reverse group-data-[stuck=true]/pinned:items-center"
    >
      <div className="flex items-center gap-2 p-2 border-b border-line group-data-[stuck=true]/pinned:min-w-0 group-data-[stuck=true]/pinned:flex-1 group-data-[stuck=true]/pinned:border-b-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {content && <ContentTypeButton temporaryContent={content} />}
          {canPresent && highlights && highlights.length > 0 && (
            <button
              type="button"
              onClick={() => clearHighlights.mutate()}
              disabled={clearHighlights.isPending}
              className="flex items-center justify-center h-8 w-8 text-fg-label rounded-lg hover:bg-hover hover:text-fg disabled:opacity-50 shrink-0"
              aria-label={t('controls.clearHighlights')}
            >
              {clearHighlights.isPending ? (
                <Loader2 size={16} strokeWidth={1.5} className="animate-spin" />
              ) : (
                <Eraser size={16} strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
        {headerActions}
        <PreviewScreenPicker placement="down" previewContent={previewContent} />
      </div>
      <div className="w-full shrink-0 p-2 transition-[width] duration-200 group-data-[stuck=true]/pinned:w-2/5">
        <LivePreview
          previewContent={previewContent}
          hideBackground={hideBackground}
          hideClock={hideClock}
          playVideo={false}
        />
      </div>
    </div>
  )
}
