import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useHostFxAction } from './useHostFxAction'
import { hostFxErrorText } from '../utils/hostFxErrorText'

/** Puts back a latency ping's loop a cut-short measurement left on the console. */
export function useRestorePing() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const restore = useHostFxAction<object>('host_fx_ping_routing')
  return (slotId: string) =>
    restore.mutate(
      { slotId, action: 'restore' },
      {
        onSuccess: () => showToast(t('hostFx.ping.restored'), 'success'),
        onError: (error) => showToast(hostFxErrorText(error, t), 'error'),
      },
    )
}
