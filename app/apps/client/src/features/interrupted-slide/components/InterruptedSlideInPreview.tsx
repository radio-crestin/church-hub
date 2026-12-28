import { useTranslation } from 'react-i18next'

import { formatClockTime } from '~/features/presentation/utils/formatClockTime'
import { useIsPhone } from '~/hooks/useIsPhone'
import { DismissOfferButton } from './DismissOfferButton'
import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import { PutBackButton } from './PutBackButton'
import { useInterruptedSlide } from '../hooks/useInterruptedSlide'
import { useInterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'
import type { InterruptedSlide } from '../types'

/**
 * In the middle of the live preview, empty since Church Hub stopped: the
 * slide that was there, and one press to put it back. It stands on the
 * picture, so nothing on the page moves when it comes or goes. A phone has
 * it at the bottom of every page instead (InterruptedSlideStrip).
 */
export function InterruptedSlideInPreview() {
  const slide = useInterruptedSlide()
  const isPhone = useIsPhone()
  return slide && !isPhone && <PreviewOffer slide={slide} />
}

function PreviewOffer({ slide }: { slide: InterruptedSlide }) {
  const { t } = useTranslation('presentation')
  const offer = useInterruptedSlideOffer(slide)
  // A small preview (a narrow column, a tablet's once its page scrolls) keeps
  // the name and the button.
  const inRoom = '[@container_(width<20rem)_or_(height<11rem)]:hidden'

  return (
    <div className="absolute inset-0 flex items-center justify-center p-2 [container-type:size]">
      <section
        aria-label={t('interrupted.label')}
        data-testid="interrupted-slide"
        data-interrupted-in-page
        className="relative flex w-full max-w-md flex-col gap-3 rounded-lg border border-line bg-panel p-3 [@container_(height<8.5rem)]:gap-1.5 [@container_(height<8.5rem)]:p-2"
      >
        <div className="flex min-w-0 items-center gap-3 pr-8 touch:pr-10">
          <InterruptedSlidePicture slide={slide} className={`w-28 ${inRoom}`} />
          <div className="min-w-0 flex-1 text-sm">
            <p
              data-testid="interrupted-slide-name"
              className="line-clamp-2 font-medium text-balance text-fg [@container_(height<8.5rem)]:line-clamp-1"
            >
              {offer.name}
            </p>
            {slide.schedule && (
              <p className={`truncate text-fg-body ${inRoom}`}>
                {slide.schedule.title}
              </p>
            )}
            <p className={`text-xs text-pretty text-fg-hint ${inRoom}`}>
              {t('interrupted.shownAt', {
                time: formatClockTime(new Date(slide.shownAt)),
              })}
            </p>
          </div>
        </div>
        <PutBackButton offer={offer} />
        <DismissOfferButton
          offer={offer}
          className="absolute top-1.5 right-1.5"
        />
      </section>
    </div>
  )
}
