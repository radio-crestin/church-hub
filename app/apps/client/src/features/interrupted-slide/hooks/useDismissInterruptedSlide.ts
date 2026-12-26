import { useMutation, useQueryClient } from '@tanstack/react-query'

import { usePresentProblemToast } from '~/features/presentation/hooks/usePresentProblemToast'
import { interruptedSlideKey } from './interruptedSlideKey'
import { dismissInterruptedSlide } from '../service/interruptedSlideApi'

export function useDismissInterruptedSlide() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()
  return useMutation({
    mutationFn: dismissInterruptedSlide,
    onSuccess: () => queryClient.setQueryData(interruptedSlideKey, null),
    onError,
  })
}
