import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { CornerShowButton } from './CornerShowButton'
import { ContentTypeButton } from '../../components/ContentTypeButton'
import { HideButton } from '../../components/HideButton'
import { ScreenThumbnail } from '../../components/ScreenThumbnail'
import { usePresentationState } from '../../hooks/usePresentationState'
import { usePreviewScreen } from '../../hooks/usePreviewScreen'
import { hasScreenContent } from '../../utils/hasScreenContent'
import { workOnWebPage } from '../store/workedWebPage'
import type { WorkedWebPage } from '../types'

export interface OnScreensControls {
  onHide: () => void
  isHiding: boolean
  onPrev: () => void
  onNext: () => void
  canMove: boolean
}

const STEP =
  'flex h-9 items-center gap-2 rounded-lg bg-field px-3.5 text-sm font-medium text-fg transition-colors hover:bg-hover'

/**
 * Under a page that only the operator sees: what the church sees now, outlined
 * as live, with its own Hide, previous and next, as at the bottom of a phone.
 * A click on the picture gives the preview back to it. At its right end, the
 * page's own Show while it is set up: under the page, so it covers none of it.
 */
export function OnScreensStrip({
  page,
  onHide,
  isHiding,
  onPrev,
  onNext,
  canMove,
}: OnScreensControls & { page: WorkedWebPage }) {
  const { t } = useTranslation(['presentation', 'bible'])
  const { data: state } = usePresentationState()
  const { previewScreen } = usePreviewScreen()
  const content = state?.temporaryContent
  const isLive = hasScreenContent(state) && !state?.isHidden

  return (
    <div
      data-testid="on-screens-strip"
      className="flex shrink-0 flex-wrap items-center gap-3 pt-3"
    >
      <button
        type="button"
        aria-label={t('webPage.backToPreview')}
        onClick={() => workOnWebPage(null)}
        className={`w-24 shrink-0 overflow-hidden rounded-lg bg-black ring-2 focus:outline-none focus-visible:ring-focus ${isLive ? 'ring-live' : 'ring-line-strong'}`}
      >
        <span className="pointer-events-none block">
          {previewScreen && <ScreenThumbnail screenId={previewScreen.id} />}
        </span>
      </button>
      {isLive ? (
        <>
          <div className="min-w-0">
            <p className="pb-0.5 text-xs text-fg-hint">
              {t('webPage.onScreensNow')}
            </p>
            {content && <ContentTypeButton temporaryContent={content} />}
          </div>
          <HideButton onHide={onHide} isHiding={isHiding} />
          {canMove && (
            <div className="flex gap-2">
              <button type="button" onClick={onPrev} className={STEP}>
                <ChevronLeft size={16} strokeWidth={1.5} />
                {t('bible:controls.prev')}
              </button>
              <button type="button" onClick={onNext} className={STEP}>
                {t('bible:controls.next')}
                <ChevronRight size={16} strokeWidth={1.5} />
              </button>
            </div>
          )}
        </>
      ) : (
        <div>
          <p className="text-sm font-medium text-fg">
            {t('webPage.nothingOnScreens')}
          </p>
          <p className="text-xs text-fg-hint">{t('webPage.waitsHere')}</p>
        </div>
      )}
      {!page.isUndecided && (
        <CornerShowButton
          page={page}
          className="ml-auto h-11 rounded-lg px-5 text-sm"
        />
      )}
    </div>
  )
}
