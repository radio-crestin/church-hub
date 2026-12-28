import { useTranslation } from 'react-i18next'

import { useDismissInterruptedSlide } from './useDismissInterruptedSlide'
import { useResumeInterruptedSlide } from './useResumeInterruptedSlide'
import type { InterruptedSlide } from '../types'
import { interruptedSlideName } from '../utils/interruptedSlideName'

/** The slide's name and the two answers to it, wherever the offer is drawn. */
export function useInterruptedSlideOffer(slide: InterruptedSlide) {
  const { t } = useTranslation([
    'presentation',
    'gallery',
    'schedules',
    'countdown',
  ])
  const resume = useResumeInterruptedSlide(slide)
  const dismiss = useDismissInterruptedSlide()
  return {
    name: interruptedSlideName(slide.content, t),
    putBack: () => resume.mutate(),
    dismiss: () => dismiss.mutate(),
    isBusy: resume.isPending || dismiss.isPending,
  }
}

export type InterruptedSlideOffer = ReturnType<typeof useInterruptedSlideOffer>
