import { MonitorUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { Button } from '~/ui/button'
import { DismissOfferButton } from './DismissOfferButton'
import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import { PutBackButton } from './PutBackButton'
import { useInterruptedSlide } from '../hooks/useInterruptedSlide'
import { useInterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'
import type { InterruptedSlide } from '../types'

/**
 * On a page without the projector's picture (Settings, Music, the Mixer), the
 * slide a crash took off the screens as a section of the sidebar, like the
 * music's. It gives way to the page's own (InterruptedSlideInPreview), by CSS
 * alone: a page kept hidden is out of the document, so only the one shown
 * counts. Collapsed to icons, one button named after the slide.
 */
export function InterruptedSlideInSidebar({
  isCollapsed,
}: {
  isCollapsed: boolean
}) {
  const slide = useInterruptedSlide()
  const isPhone = useIsPhone()
  return (
    slide &&
    !isPhone && <SidebarOffer slide={slide} isCollapsed={isCollapsed} />
  )
}

function SidebarOffer({
  slide,
  isCollapsed,
}: {
  slide: InterruptedSlide
  isCollapsed: boolean
}) {
  const { t } = useTranslation('presentation')
  const offer = useInterruptedSlideOffer(slide)

  return (
    <section
      aria-label={t('interrupted.label')}
      data-testid="interrupted-slide"
      className="@container shrink-0 border-t border-line p-2 group-has-[[data-interrupted-in-page]]/app:hidden"
    >
      {isCollapsed ? (
        <div className="flex justify-center">
          <Button
            size="icon"
            onClick={offer.putBack}
            disabled={offer.isBusy}
            aria-label={t('interrupted.putBackNamed', { slide: offer.name })}
            data-testid="interrupted-slide-resume"
          >
            <MonitorUp size={18} strokeWidth={1.5} />
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="relative flex min-w-0 items-center gap-2">
            <InterruptedSlidePicture slide={slide} className="w-16" />
            <div className="min-w-0 flex-1">
              <p className="truncate pr-7 touch:pr-10 text-xs text-fg-hint">
                {t('interrupted.wasOnScreen')}
              </p>
              <p
                data-testid="interrupted-slide-name"
                data-tooltip={offer.name}
                className="truncate text-sm font-medium text-fg touch:pr-10"
              >
                {offer.name}
              </p>
            </div>
            <DismissOfferButton
              offer={offer}
              className="absolute -top-1 -right-1 h-7 w-7"
            />
          </div>
          <PutBackButton offer={offer} />
        </div>
      )}
    </section>
  )
}
