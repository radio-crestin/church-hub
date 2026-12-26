import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { PreviewScreenPicker } from './PreviewScreenPicker'
import { useCanPresent } from '../hooks/useCanPresent'
import type { TemporaryContent } from '../types'

interface PreviewNavControlsProps {
  onPrev: () => void
  onNext: () => void
  canPrev: boolean
  canNext: boolean
  /** While a move is in flight presses are ignored; the buttons never dim for it (no flicker). */
  isBusy?: boolean
  /** Previous and Next are there; off, only the preview's choices. */
  showSteps?: boolean
  /** Hover titles, when they say more than Previous / Next (e.g. "Previous verse"). */
  prevTitle?: string
  nextTitle?: string
  /** Test ids become `${testIdPrefix}-prev` / `-next`. */
  testIdPrefix?: string
  /** The page's own choice about its preview, beside the screen's (the song's chords). */
  extraChoice?: ReactNode
  /** What the preview shows instead of the live content (a staged slide). */
  previewContent?: TemporaryContent | null
}

/**
 * The row under every live preview: Previous, Next, and the screen the
 * previews mirror. Previous and Next only for who may present; as the preview
 * narrows they sit tighter, then keep only their arrows, then move above the
 * choices, to stay centred.
 */
export function PreviewNavControls({
  onPrev,
  onNext,
  canPrev,
  canNext,
  isBusy = false,
  showSteps = true,
  prevTitle,
  nextTitle,
  testIdPrefix,
  extraChoice,
  previewContent,
}: PreviewNavControlsProps) {
  const { t } = useTranslation('bible')
  const hasSteps = useCanPresent() && showSteps
  const button =
    'flex h-9 touch:max-lg:h-11 items-center gap-2 px-3.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50'
  const tight = extraChoice
    ? '@min-[23rem]:@max-[25rem]:gap-1 @min-[23rem]:@max-[25rem]:px-2.5'
    : ''
  const buttonLabel = extraChoice
    ? '@max-[23rem]:sr-only'
    : '@max-[19.5rem]:sr-only'
  // Too narrow for one line with Previous / Next centred: the choices take a
  // line of their own under them.
  const twoLines = extraChoice
    ? {
        row: '@max-[16.5rem]:grid-cols-1',
        choices: '@max-[16.5rem]:order-last',
      }
    : {
        row: '@max-[12.5rem]:grid-cols-1',
        choices: '@max-[12.5rem]:order-last',
      }

  return (
    <div
      data-testid={testIdPrefix ? `${testIdPrefix}-controls` : undefined}
      className="@container flex-shrink-0 pt-3"
    >
      {/* Three columns: the preview's choices at the left edge, Previous / Next
          centred, and an empty column that keeps them centred. */}
      <div
        className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 ${hasSteps ? twoLines.row : ''}`}
      >
        <div
          className={`flex items-center gap-2 justify-self-start @max-[25rem]:gap-1 @max-[6rem]:flex-wrap ${twoLines.choices}`}
        >
          <PreviewScreenPicker align="start" previewContent={previewContent} />
          {extraChoice}
        </div>
        {hasSteps && (
          <div className="flex items-center justify-center gap-2 @max-[6rem]:flex-wrap">
            <button
              type="button"
              onClick={() => !isBusy && onPrev()}
              disabled={!canPrev}
              data-tooltip={prevTitle ?? t('controls.prev')}
              data-testid={testIdPrefix ? `${testIdPrefix}-prev` : undefined}
              className={`${button} ${tight} bg-field text-fg hover:bg-hover`}
            >
              <ChevronLeft size={16} strokeWidth={1.5} />
              <span className={buttonLabel}>{t('controls.prev')}</span>
            </button>
            <button
              type="button"
              onClick={() => !isBusy && onNext()}
              disabled={!canNext}
              data-tooltip={nextTitle ?? t('controls.next')}
              data-testid={testIdPrefix ? `${testIdPrefix}-next` : undefined}
              className={`${button} ${tight} bg-primary text-white hover:bg-primary/90`}
            >
              <span className={buttonLabel}>{t('controls.next')}</span>
              <ChevronRight size={16} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
