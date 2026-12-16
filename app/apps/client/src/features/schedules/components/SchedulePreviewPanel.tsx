import { Eraser, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import {
  ContentTypeButton,
  LivePreview,
  useCanPresent,
  useClearTemporaryContent,
  usePresentationState,
  useWebSocket,
} from '~/features/presentation'
import { PreviewNavControls } from '~/features/presentation/components/PreviewNavControls'
import { PreviewStage } from '~/features/presentation/components/PreviewStage'
import {
  useClearSlideHighlights,
  useSlideHighlights,
} from '~/features/presentation/hooks/useSlideHighlights'
import { KeyboardShortcutBadge } from '~/ui/kbd'

interface SchedulePreviewPanelProps {
  canNavigatePrev: boolean
  canNavigateNext: boolean
  onPrevSlide: () => void
  onNextSlide: () => void
}

export function SchedulePreviewPanel({
  canNavigatePrev,
  canNavigateNext,
  onPrevSlide,
  onNextSlide,
}: SchedulePreviewPanelProps) {
  const { t } = useTranslation(['schedules', 'bible'])

  // Connect to WebSocket for real-time updates
  useWebSocket()

  const { data: state } = usePresentationState()
  const clearTemporary = useClearTemporaryContent()

  // Highlight management
  const { data: highlights } = useSlideHighlights()
  const clearHighlights = useClearSlideHighlights()
  // Who only follows the screens (Worship team) sees them without controls.
  const canPresent = useCanPresent()
  const hasHighlights = highlights && highlights.length > 0

  // Check if we have active temporary content
  const hasTemporaryContent = !!state?.temporaryContent
  const isHidden = state?.isHidden ?? true
  const isLive = !isHidden && hasTemporaryContent

  const handleHide = async () => {
    await clearTemporary.mutateAsync()
  }

  // Always use schedule-aware navigation (onPrevSlide/onNextSlide)
  // instead of navigateTemporary which only knows about the current song
  const handlePrev = () => {
    onPrevSlide()
  }

  const handleNext = () => {
    onNextSlide()
  }

  return (
    <div className="flex flex-col lg:h-full bg-panel rounded-xl border border-line">
      {/* Header with LIVE indicator and controls */}
      <div className="flex items-center justify-between p-2 lg:p-3 border-b border-line">
        {/* Left side - Content type button and clear highlights */}
        <div className="flex items-center gap-2">
          {state?.temporaryContent && (
            <ContentTypeButton temporaryContent={state.temporaryContent} />
          )}
          {hasHighlights && canPresent && (
            <button
              type="button"
              onClick={() => clearHighlights.mutate()}
              disabled={clearHighlights.isPending}
              className="flex items-center gap-1.5 px-2 py-1.5 text-sm text-fg-label rounded-lg border border-line hover:bg-hover disabled:opacity-50 transition-colors"
              title={t('bible:controls.clearHighlights')}
            >
              {clearHighlights.isPending ? (
                <Loader2 size={16} className="animate-spin" strokeWidth={1.5} />
              ) : (
                <Eraser size={16} strokeWidth={1.5} />
              )}
            </button>
          )}
        </div>
        {/* Right side - LIVE indicator and controls */}
        <div className="flex items-center gap-2">
          {/* LIVE Indicator */}
          <div className="flex items-center gap-1.5 px-2 py-1">
            <span
              className={`w-2 h-2 rounded-full ${
                isLive ? 'bg-live' : 'bg-line-strong'
              }`}
            />
            <span
              className={`text-xs font-semibold ${
                isLive ? 'text-live' : 'text-fg-hint'
              }`}
            >
              {t('common:indicators.live')}
            </span>
          </div>

          {/* Hide/Show Button */}
          {!canPresent ? null : isLive ? (
            <button
              type="button"
              onClick={handleHide}
              disabled={clearTemporary.isPending}
              className="flex items-center gap-1.5 px-2 lg:px-3 py-1.5 text-sm text-fg-body rounded-lg border border-line hover:bg-hover disabled:opacity-50 transition-colors"
              title={`${t('bible:controls.hide')} (Esc)`}
            >
              {clearTemporary.isPending ? (
                <Loader2 size={18} className="animate-spin" />
              ) : (
                <EyeOff size={18} />
              )}
              <span className="hidden sm:inline">
                {t('bible:controls.hide')}
              </span>
              <KeyboardShortcutBadge
                shortcut="Escape"
                variant="muted"
                className="hidden sm:inline-block"
              />
            </button>
          ) : (
            <button
              type="button"
              disabled
              title={t('bible:controls.showHint')}
              className="flex items-center gap-1.5 px-2 lg:px-3 py-1.5 text-sm text-fg-hint rounded-lg border border-line opacity-50 cursor-not-allowed"
            >
              <Eye size={18} />
              <span className="hidden sm:inline">
                {t('bible:controls.show')}
              </span>
            </button>
          )}
        </div>
      </div>

      <PreviewStage
        className="p-2 lg:p-3"
        controls={
          <PreviewNavControls
            onPrev={handlePrev}
            onNext={handleNext}
            canPrev={canNavigatePrev}
            canNext={canNavigateNext}
            isBusy={clearTemporary.isPending}
            testIdPrefix="schedule-preview"
          />
        }
      >
        <LivePreview />
      </PreviewStage>
    </div>
  )
}
