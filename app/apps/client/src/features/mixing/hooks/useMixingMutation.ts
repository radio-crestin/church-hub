import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { MIXING_QUERY_KEY } from '../constants'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/**
 * A Mixing write: a refusal is said in a toast, and everything Mixing shows
 * is read again after. Writes sharing a `scope` run one after another.
 */
export function useMixingMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
  scope?: string,
) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  return useMutation({
    mutationFn,
    scope: scope ? { id: scope } : undefined,
    onError: (error) => showToast(t(mixingErrorKey(error)), 'error'),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: MIXING_QUERY_KEY }),
  })
}
