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
 * music's. It gives way to the page's own (InterruptedSlideInPreview) while
 * that one is in view, by CSS alone: a page kept hidden is out of the
 * document, so only the one shown counts. Collapsed to icons, the picture and
 * the name stand over the button: a touch screen has no tooltip to say them.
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
        <div className="flex flex-col items-center gap-1 text-center text-xs">
          <InterruptedSlidePicture slide={slide} className="w-16" />
          <p
            data-testid="interrupted-slide-name"
            className="line-clamp-2 w-full font-medium break-words text-fg"
          >
            {offer.title}
          </p>
          {offer.place && <p className="text-fg-label">{offer.place}</p>}
          <div className="flex flex-wrap justify-center">
            <Button
              size="icon"
              onClick={offer.putBack}
              disabled={offer.isBusy}
              aria-label={t('interrupted.putBackNamed', {
                slide: [offer.title, offer.place].filter(Boolean).join(', '),
              })}
              data-testid="interrupted-slide-resume"
            >
              <MonitorUp size={18} strokeWidth={1.5} />
            </Button>
            <DismissOfferButton offer={offer} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <InterruptedSlidePicture slide={slide} className="w-16" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-fg-hint">
                {t('interrupted.wasOnScreen')}
              </p>
              <p
                data-testid="interrupted-slide-name"
                data-tooltip={offer.title}
                className="truncate text-sm font-medium text-fg"
              >
                {offer.title}
              </p>
              {offer.place && (
                <p className="truncate text-xs text-fg-label">{offer.place}</p>
              )}
            </div>
            <DismissOfferButton
              offer={offer}
              className="-mr-1 h-7 w-7 shrink-0 self-start"
            />
          </div>
          <PutBackButton offer={offer} />
        </div>
      )}
    </section>
  )
}
