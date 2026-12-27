import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { AUTOMATIONS_QUERY_KEY } from '../constants'
import { automationErrorKey } from '../utils/automationErrorKey'

/**
 * A change to the automations: a refusal is said in a toast, and the page is
 * read again after. The setting it changed may show on another page too, so
 * what those have read is out of date and read again when they open.
 */
export function useAutomationMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  onSuccess?: (result: TResult) => void,
) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('automations')
  return useMutation({
    mutationFn,
    onSuccess,
    onError: (error) => showToast(t(automationErrorKey(error)), 'error'),
    onSettled: () => {
      queryClient.invalidateQueries({ refetchType: 'none' })
      queryClient.invalidateQueries({ queryKey: AUTOMATIONS_QUERY_KEY })
    },
  })
}
