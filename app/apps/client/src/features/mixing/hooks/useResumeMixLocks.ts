import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { MIXING_QUERY_KEY } from '../constants'
import { resumeMixLocks } from '../service/resumeMixLocks'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/** Gives held parameters back to automation. */
export function useResumeMixLocks() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  return useMutation({
    mutationFn: resumeMixLocks,
    onError: (error) => showToast(t(mixingErrorKey(error)), 'error'),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: MIXING_QUERY_KEY }),
  })
}
