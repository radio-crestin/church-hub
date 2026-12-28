import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useDismissInterruptedSlide } from './useDismissInterruptedSlide'
import { useResumeInterruptedSlide } from './useResumeInterruptedSlide'
import type { InterruptedSlide } from '../types'
import { ignorePresses } from '../utils/ignorePresses'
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
  const answered = useRef(false)
  const answer = (mutation: typeof resume | typeof dismiss) => {
    answered.current = true
    ignorePresses()
    mutation.mutate()
  }
  // Again as the offer leaves, however slowly the server answered: something
  // else stands under the finger from then on.
  useLayoutEffect(() => () => void (answered.current && ignorePresses()), [])
  const name = interruptedSlideName(slide, t)
  const program = slide.schedule?.title
  return {
    ...name,
    /** The program it is a step of, unless that is its title already. */
    program: program === name.title ? undefined : program,
    putBack: () => answer(resume),
    dismiss: () => answer(dismiss),
    isBusy: resume.isPending || dismiss.isPending,
  }
}

export type InterruptedSlideOffer = ReturnType<typeof useInterruptedSlideOffer>
