import { useTranslation } from 'react-i18next'

import { DismissOfferButton } from './DismissOfferButton'
import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import { PutBackButton } from './PutBackButton'
import { useInterruptedSlide } from '../hooks/useInterruptedSlide'
import { useInterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'
import type { InterruptedSlide } from '../types'

/**
 * A phone's: the slide a crash took off the screens, on every page, in the
 * place and size of the live bar (PhoneLiveBar), gone while nothing shows.
 * Put back, the slide's picture stays where it was and the bar's own buttons
 * take the place of these.
 */
export function InterruptedSlideStrip() {
  const slide = useInterruptedSlide()
  return slide && <StripOffer slide={slide} />
}

function StripOffer({ slide }: { slide: InterruptedSlide }) {
  const { t } = useTranslation('presentation')
  const offer = useInterruptedSlideOffer(slide)

  return (
    <section
      aria-label={t('interrupted.label')}
      data-testid="interrupted-slide"
      className="flex h-16 items-center gap-2 border-t border-line bg-panel px-3"
    >
      <InterruptedSlidePicture slide={slide} className="w-[min(6rem,26.5vw)]" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs text-fg-hint">
          {t('interrupted.wasOnScreen')}
        </p>
        <p
          data-testid="interrupted-slide-name"
          className="truncate text-sm leading-tight font-medium text-fg"
        >
          {offer.title}
        </p>
        {offer.place && (
          <p className="truncate text-xs text-fg-label">{offer.place}</p>
        )}
      </div>
      <PutBackButton offer={offer} short className="h-11 shrink-0" />
      <DismissOfferButton offer={offer} className="-mr-3 h-11 w-11 shrink-0" />
    </section>
  )
}
