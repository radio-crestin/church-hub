import type { TFunction } from 'i18next'

import { isCountdownShown } from '~/features/countdown/utils/isCountdownShown'
import type { TemporaryContent } from '~/features/presentation/types'
import { contentLink } from '~/features/presentation/utils/contentLink'

/** What the slide is, in a few words: "Joy to the World, slide 4 of 7". */
export function interruptedSlideName(
  content: TemporaryContent,
  t: TFunction<['presentation', 'gallery', 'schedules', 'countdown']>,
): string {
  const place = (index: number, total: number) =>
    t('presentation:interrupted.place', { current: index + 1, total })
  switch (content.type) {
    case 'song': {
      const { title, currentSlideIndex, slides } = content.data
      return `${title}, ${place(currentSlideIndex, slides.length)}`
    }
    case 'deck_slide':
      return place(content.data.slideIndex, content.data.slideCount)
    case 'versete_tineri':
      return (
        content.data.entries[content.data.currentEntryIndex]?.reference ?? ''
      )
    case 'announcement':
      if (!content.data.content && isCountdownShown(content.countdown))
        return t('countdown:title')
      return t('schedules:slideTemplates.announcement')
    case 'scene':
      return content.data.obsSceneName
    case 'image':
    case 'video':
      return t(`gallery:kinds.${content.type}`)
    default:
      return contentLink(content, () => '')?.label ?? ''
  }
}
