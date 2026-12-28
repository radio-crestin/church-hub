import type { TFunction } from 'i18next'

import { isCountdownShown } from '~/features/countdown/utils/isCountdownShown'
import { contentLink } from '~/features/presentation/utils/contentLink'
import type { InterruptedSlide } from '../types'

interface InterruptedSlideName {
  /** What it is of: "Joy to the World". */
  title: string
  /** Which of its slides, apart, so a long title never cuts it off: "slide 4 of 7". */
  place?: string
}

export function interruptedSlideName(
  { content, schedule }: InterruptedSlide,
  t: TFunction<['presentation', 'gallery', 'schedules', 'countdown']>,
): InterruptedSlideName {
  const place = (index: number, total: number) =>
    t('presentation:interrupted.place', { current: index + 1, total })
  switch (content.type) {
    case 'song': {
      const { title, currentSlideIndex, slides } = content.data
      return { title, place: place(currentSlideIndex, slides.length) }
    }
    case 'deck_slide':
      return {
        title: schedule?.title ?? '',
        place: place(content.data.slideIndex, content.data.slideCount),
      }
    case 'versete_tineri':
      return {
        title:
          content.data.entries[content.data.currentEntryIndex]?.reference ?? '',
      }
    case 'announcement':
      return {
        title:
          !content.data.content && isCountdownShown(content.countdown)
            ? t('countdown:title')
            : t('schedules:slideTemplates.announcement'),
      }
    case 'scene':
      return { title: content.data.obsSceneName }
    case 'image':
    case 'video':
      return { title: t(`gallery:kinds.${content.type}`) }
    default:
      return { title: contentLink(content, () => '')?.label ?? '' }
  }
}
