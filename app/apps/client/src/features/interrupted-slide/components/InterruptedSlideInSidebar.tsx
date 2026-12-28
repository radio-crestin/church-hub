import { useTranslation } from 'react-i18next'

import { useIsPhone } from '~/hooks/useIsPhone'
import { useMediaQuery } from '~/hooks/useMediaQuery'
import { DismissOfferButton } from './DismissOfferButton'
import { InterruptedSlidePicture } from './InterruptedSlidePicture'
import { OfferWords } from './OfferWords'
import { PutBackButton } from './PutBackButton'
import { PutBackPictureButton } from './PutBackPictureButton'
import { useInterruptedSlide } from '../hooks/useInterruptedSlide'
import { useInterruptedSlideOffer } from '../hooks/useInterruptedSlideOffer'
import type { InterruptedSlide } from '../types'

interface SidebarProps {
  isCollapsed: boolean
}

/**
 * On a page without the projector's picture (Settings, Music, the Mixer), the
 * slide a crash took off the screens as a section of the sidebar, like the
 * music's. It gives way to the page's own (InterruptedSlideInPreview) while
 * that one is in view, by CSS alone: a page kept hidden is out of the
 * document, so only the one shown counts.
 */
export function InterruptedSlideInSidebar({ isCollapsed }: SidebarProps) {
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
}: SidebarProps & { slide: InterruptedSlide }) {
  const { t } = useTranslation('presentation')
  // A phone held sideways: the pages above keep their room.
  const isLow = useMediaQuery('(max-height: 559px)')
  const Offer = isCollapsed
    ? isLow
      ? PictureAlone
      : PictureOverWords
    : isLow
      ? PictureBesideWords
      : WordsOverButton

  return (
    <section
      aria-label={t('interrupted.label')}
      data-testid="interrupted-slide"
      className="@container shrink-0 border-t border-line p-2 group-has-[[data-interrupted-in-page]]/app:hidden"
    >
      <Offer slide={slide} />
    </section>
  )
}

function WordsOverButton({ slide }: { slide: InterruptedSlide }) {
  const offer = useInterruptedSlideOffer(slide)
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <InterruptedSlidePicture slide={slide} className="w-16" />
        <OfferWords offer={offer} />
        <DismissOfferButton
          offer={offer}
          className="-mr-1 h-7 w-7 shrink-0 self-start"
        />
      </div>
      <PutBackButton offer={offer} />
    </div>
  )
}

function PictureBesideWords({ slide }: { slide: InterruptedSlide }) {
  const offer = useInterruptedSlideOffer(slide)
  return (
    <div className="flex min-w-0 items-center gap-2">
      <PutBackPictureButton slide={slide} offer={offer} />
      <OfferWords offer={offer} />
      <DismissOfferButton offer={offer} className="-mr-1 shrink-0" />
    </div>
  )
}

/** The sidebar's words are for a touch screen: it has no tooltip to say them. */
function PictureOverWords({ slide }: { slide: InterruptedSlide }) {
  const offer = useInterruptedSlideOffer(slide)
  return (
    <div className="flex flex-col items-center gap-1 text-center text-xs">
      <PutBackPictureButton slide={slide} offer={offer} />
      <p
        data-testid="interrupted-slide-name"
        className="line-clamp-2 w-full font-medium break-words text-fg"
      >
        {offer.title}
      </p>
      {offer.place && <p className="text-fg-label">{offer.place}</p>}
      <DismissOfferButton offer={offer} />
    </div>
  )
}

function PictureAlone({ slide }: { slide: InterruptedSlide }) {
  const offer = useInterruptedSlideOffer(slide)
  return (
    <div className="flex justify-center">
      <PutBackPictureButton slide={slide} offer={offer} />
    </div>
  )
}
