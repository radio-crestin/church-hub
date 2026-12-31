import { Loader2, Square } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { PhoneBottomBar } from '~/ui/layout/phone-bottom-bar'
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
 * The phone's live row while one works on a web page: the screen, what is live
 * there and its Stop. With the page itself there, or nothing, it is empty: the
 * page's own button at the top hides it.
 */
export function WebPagePhoneBar({
  page,
  onHide,
  isHiding,
}: WebPagePhoneBarProps) {
  const { t } = useTranslation('bible')
  const { data: state } = usePresentationState()
  const isOtherLive =
    hasScreenContent(state) && !state?.isHidden && !page.isOnScreens
  const content = state?.temporaryContent
  return (
    <PhoneBottomBar keepsTabBar>
      {isOtherLive && (
        <div
          data-testid="web-page-controls"
          className="flex items-center gap-2 border-t border-line bg-panel px-3 py-1"
        >
          <LiveThumbnailButton testId="web-page" />
          {content && <ContentTypeButton temporaryContent={content} iconOnly />}
          <button
            type="button"
            onClick={onHide}
            disabled={isHiding}
            aria-label={t('controls.hide')}
            data-testid="web-page-stop-other"
            className="ml-auto flex h-14 w-12 shrink-0 items-center justify-center rounded-lg bg-danger-tint text-danger transition-colors enabled:active:bg-danger-fill enabled:active:text-white disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus"
          >
            {isHiding ? (
              <Loader2 size={20} strokeWidth={1.5} className="animate-spin" />
            ) : (
              <Square size={16} strokeWidth={2} fill="currentColor" />
            )}
          </button>
        </div>
      )}
    </PhoneBottomBar>
  )
}
