import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { MIXING_QUERY_KEY } from '../constants'
import { connectConsole } from '../service/connectConsole'
import { disconnectConsole } from '../service/disconnectConsole'
import { mixingErrorKey } from '../utils/mixingErrorKey'

/** Connects to a console or forgets it; everything Mixing shows is read again after. */
export function useConsoleConnection() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')
  const options = {
    onError: (error: unknown) => showToast(t(mixingErrorKey(error)), 'error'),
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: MIXING_QUERY_KEY }),
  }
  const connect = useMutation({ mutationFn: connectConsole, ...options })
  const disconnect = useMutation({ mutationFn: disconnectConsole, ...options })
  return { connect, disconnect }
}
