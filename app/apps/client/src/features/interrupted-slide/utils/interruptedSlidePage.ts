import type { NavigateOptions } from '@tanstack/react-router'

import { contentLink } from '~/features/presentation/utils/contentLink'
import type { InterruptedSlide } from '../types'

/** Where the slide came from: its program, its song, its chapter. */
export function interruptedSlidePage({
  schedule,
  content,
}: InterruptedSlide): NavigateOptions {
  if (schedule) {
    return {
      to: '/schedules/$scheduleId',
      params: { scheduleId: String(schedule.id) },
    } as NavigateOptions
  }
  return (
    contentLink(content, () => '')?.target ??
    ({ to: '/present' } as NavigateOptions)
  )
}
