import { Loader2, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PhoneBottomBar } from '~/ui/layout/phone-bottom-bar'
import { CornerShowButton } from './CornerShowButton'
import { ContentTypeButton } from '../../components/ContentTypeButton'
import { LiveThumbnailButton } from '../../components/LiveThumbnailButton'
import { usePresentationState } from '../../hooks/usePresentationState'
import { hasScreenContent } from '../../utils/hasScreenContent'
import type { WorkedWebPage } from '../types'

interface WebPagePhoneBarProps {
  page: WorkedWebPage
  onHide: () => void
  isHiding: boolean
}

/**
 * The phone's live row while one works on a web page: the screen, then the
 * page's Show or what is live, then Stop. Stop keeps its own place at the end,
 * so a second tap on it never lands on Show.
 */
export function WebPagePhoneBar({
  page,
  onHide,
  isHiding,
}: WebPagePhoneBarProps) {
  const { t } = useTranslation('bible')
  const { data: state } = usePresentationState()
  const isLive = hasScreenContent(state) && !state?.isHidden
  const content = state?.temporaryContent
  // Show is over the page still.
  if (page.isUndecided && !isLive) return null
  return (
    <PhoneBottomBar keepsTabBar>
      <div
        data-testid="web-page-controls"
        className="flex items-center gap-2 border-t border-line bg-panel px-3 py-1"
      >
        {isLive && <LiveThumbnailButton testId="web-page" />}
        {page.isOnScreens
          ? content && <ContentTypeButton temporaryContent={content} iconOnly />
          : !page.isUndecided && (
              <CornerShowButton
                page={page}
                className="h-14 flex-1 rounded-lg px-2 text-sm"
              />
            )}
        {isLive ? (
          <button
            type="button"
            onClick={onHide}
            disabled={isHiding}
            aria-label={t('controls.hide')}
            data-testid="web-page-hide"
            className="ml-auto flex h-14 w-12 shrink-0 items-center justify-center rounded-lg bg-danger-tint text-danger transition-colors enabled:active:bg-danger-fill enabled:active:text-white disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {isHiding ? (
              <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
            ) : (
              <Square size={16} strokeWidth={2} fill="currentColor" />
            )}
          </button>
        ) : (
          <span className="w-12 shrink-0" aria-hidden />
        )}
      </div>
    </PhoneBottomBar>
  )
}
