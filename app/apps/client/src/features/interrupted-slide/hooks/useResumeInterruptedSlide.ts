import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'

import { setStateFromMutation } from '~/features/presentation/hooks/usePresentationControls'
import { usePresentProblemToast } from '~/features/presentation/hooks/usePresentProblemToast'
import { resumeInterruptedSlide } from '~/features/presentation/service/presentation'
import { useSchedule } from '~/features/schedules/hooks/useSchedule'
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
  // Its program is loaded while the slide waits: until a page knows the steps,
  // Next at a song's last slide would empty the screens instead of going on.
  useSchedule(slide.schedule?.id)
  return useMutation({
    mutationFn: resumeInterruptedSlide,
    onSuccess: (state) => {
      setStateFromMutation(queryClient, state)
      queryClient.setQueryData(interruptedSlideKey, null)
      void navigate(interruptedSlidePage(slide))
    },
    onError: (error) => {
      onError(error)
      // Put back from another page meanwhile: it no longer waits.
      void queryClient.invalidateQueries({ queryKey: interruptedSlideKey })
    },
  })
}
