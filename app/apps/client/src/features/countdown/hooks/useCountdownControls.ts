import { useMutation, useQueryClient } from '@tanstack/react-query'

import { setStateFromMutation } from '~/features/presentation/hooks/usePresentationControls'
import { presentationStateQueryKey } from '~/features/presentation/hooks/usePresentationState'
import { usePresentProblemToast } from '~/features/presentation/hooks/usePresentProblemToast'
import type { PresentationState } from '~/features/presentation/types'
import {
  changeCountdown,
  showCountdown,
  stopCountdown,
} from '../service/countdown'

/** Shows, changes and stops the countdown on the screens, as an operator does. */
export function useCountdownControls() {
  const queryClient = useQueryClient()
  const onError = usePresentProblemToast()
  const onSuccess = async (state: PresentationState) => {
    await queryClient.cancelQueries({ queryKey: presentationStateQueryKey })
    setStateFromMutation(queryClient, state)
  }
  return {
    show: useMutation({ mutationFn: showCountdown, onSuccess, onError }),
    change: useMutation({ mutationFn: changeCountdown, onSuccess, onError }),
    stop: useMutation({ mutationFn: stopCountdown, onSuccess, onError }),
  }
}
