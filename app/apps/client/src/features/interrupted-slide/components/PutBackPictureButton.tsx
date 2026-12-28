import { MonitorUp } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import type { InterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'
import type { InterruptedSlide } from '../types'

interface PutBackPictureButtonProps {
  slide: InterruptedSlide
  offer: InterruptedSlideOffer
}

/**
 * The slide's picture as the button that puts it back, where there is no room
 * for the words: the picture says which slide, the bar under it what it does.
 */
export function PutBackPictureButton({
  slide,
  offer,
}: PutBackPictureButtonProps) {
  const { t } = useTranslation('presentation')
  return (
    <button
      type="button"
      onClick={offer.putBack}
      disabled={offer.isBusy}
      aria-label={t('interrupted.putBackNamed', {
        slide: [offer.title, offer.place].filter(Boolean).join(', '),
      })}
      data-testid="interrupted-slide-resume"
      className="flex w-16 shrink-0 flex-col items-center rounded-lg bg-primary p-0.5 text-white transition-colors hover:bg-primary/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50"
    >
      <InterruptedSlidePicture slide={slide} className="w-full" />
      <MonitorUp size={18} strokeWidth={1.5} className="my-1" />
    </button>
  )
}
