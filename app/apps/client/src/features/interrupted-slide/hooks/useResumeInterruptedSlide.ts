import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { resumeInterruptedSlide } from '~/features/presentation'
import { setStateFromMutation } from '~/features/presentation/hooks/usePresentationControls'
import { usePresentProblemToast } from '~/features/presentation/hooks/usePresentProblemToast'
import { scheduleQuery } from '~/features/schedules/hooks/useSchedule'
import { interruptedSlideKey } from './interruptedSlideKey'
import type { InterruptedSlide } from '../types'
import { interruptedSlidePage } from '../utils/interruptedSlidePage'

/**
 * Puts the slide back on the screens and opens the page it came from, so the
 * operator goes on from there.
 */
export function useResumeInterruptedSlide(slide: InterruptedSlide) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const onError = usePresentProblemToast()
  return useMutation({
    mutationFn: resumeInterruptedSlide,
    onSuccess: async (state) => {
      setStateFromMutation(queryClient, state)
      queryClient.setQueryData(interruptedSlideKey, null)
      // Its steps first, so Next works as soon as the page is open.
      if (slide.schedule) {
        await queryClient.prefetchQuery(scheduleQuery(slide.schedule.id))
      }
      void navigate(interruptedSlidePage(slide))
    },
    onError: (error) => {
      onError(error)
      // Put back from another page meanwhile: it no longer waits.
      void queryClient.invalidateQueries({ queryKey: interruptedSlideKey })
    },
  })
}
