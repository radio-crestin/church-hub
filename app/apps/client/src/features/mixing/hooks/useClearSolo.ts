import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { LISTEN_QUERY_KEY, MIX_PARAMS_QUERY_KEY } from '../constants'
import { clearSolo } from '../service/clearSolo'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/** Clear solo: every solo on the console off, a listen too; a refusal is said in a toast. */
export function useClearSolo() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  return useMutation({
    mutationFn: clearSolo,
    scope: { id: 'listen' },
    onError: (error) => showToast(t(mixingErrorKey(error)), 'error'),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: LISTEN_QUERY_KEY })
      void queryClient.invalidateQueries({
        queryKey: [...MIX_PARAMS_QUERY_KEY, 'console'],
      })
    },
  })
}
