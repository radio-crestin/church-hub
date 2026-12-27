import { useQueryClient } from '@tanstack/react-query'

import { useAutomationMutation } from './useAutomationMutation'
import { AUTOMATIONS_LIST_KEY } from '../constants'
import type { AutomationsState } from '../types'

/** A change answered with the whole list as it is after: shown at once. */
export function useAutomationsStateMutation<TInput>(
  mutationFn: (input: TInput) => Promise<AutomationsState>,
) {
  const queryClient = useQueryClient()
  return useAutomationMutation(mutationFn, (state) =>
    queryClient.setQueryData(AUTOMATIONS_LIST_KEY, state),
  )
}
