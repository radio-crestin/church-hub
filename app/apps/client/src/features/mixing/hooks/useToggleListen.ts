import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { LISTEN_QUERY_KEY } from '../constants'
import { startListen } from '../service/startListen'
import { stopListen } from '../service/stopListen'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/**
 * Listen on a strip, or stop: `strip` solos it alone on the phones, null ends
 * the listen. A refusal is said in a toast by its code (it would feed the
 * solo loop, or the strip has no solo switch), and so are solos the console
 * didn't take back. Listens run one after another.
 */
export function useToggleListen() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  return useMutation({
    mutationFn: (strip: string | null): Promise<unknown> =>
      strip === null ? stopListen() : startListen(strip),
    scope: { id: 'listen' },
    onSuccess: (answer, strip) => {
      const failed =
        strip === null
          ? (answer as { restoreFailed: string[] }).restoreFailed
          : []
      if (failed.length > 0) {
        showToast(t('listen.restoreFailed', { count: failed.length }), 'error')
      }
    },
    onError: (error) => showToast(t(mixingErrorKey(error)), 'error'),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: LISTEN_QUERY_KEY }),
  })
}
