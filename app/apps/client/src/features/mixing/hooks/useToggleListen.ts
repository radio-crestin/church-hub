import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { LISTEN_QUERY_KEY } from '../constants'
import { MixingRequestError } from '../service/MixingRequestError'
import { startListen } from '../service/startListen'
import { stopListen } from '../service/stopListen'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/**
 * Listen on a strip, or stop: `strip` solos it alone on the phones, null ends
 * the listen. A refusal (it would feed the solo loop into itself) is said in
 * a toast. Listens run one after another.
 */
export function useToggleListen() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  return useMutation({
    mutationFn: (strip: string | null): Promise<unknown> =>
      strip === null ? stopListen() : startListen(strip),
    scope: { id: 'listen' },
    onError: (error) =>
      showToast(
        t(
          error instanceof MixingRequestError && error.status === 400
            ? 'listen.refused'
            : mixingErrorKey(error),
        ),
        'error',
      ),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: LISTEN_QUERY_KEY }),
  })
}
