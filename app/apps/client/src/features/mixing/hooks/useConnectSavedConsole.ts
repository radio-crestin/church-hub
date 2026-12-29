import { useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useMixingMutation } from './useMixingMutation'
import { MIXERS_QUERY_KEY } from '../constants'
import type { Mixer } from '../mixers/types'
import { connectSavedConsole } from '../service/connectSavedConsole'

/** Connects a saved console. A demo that takes the place of a real one in use says so, with the way back beside it. */
export function useConnectSavedConsole() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const queryClient = useQueryClient()
  const connect = useMixingMutation(async (id: string) => {
    const mixers = queryClient.getQueryData<Mixer[]>(MIXERS_QUERY_KEY)
    const demo = mixers?.find(
      (mixer) => mixer.id === id && mixer.console?.kind === 'practice',
    )
    const real = mixers?.find(
      (mixer) => mixer.active && mixer.console?.kind !== 'practice',
    )
    const status = await connectSavedConsole(id)
    if (demo && real)
      showToast(
        t('mixersPage.demoInUse', { demo: demo.name, real: real.name }),
        'info',
        {
          duration: 12_000,
          action: {
            label: t('mixersPage.backToReal', { real: real.name }),
            onClick: () => connect.mutate(real.id),
          },
        },
      )
    return status
  }, 'consoles')
  return connect
}
