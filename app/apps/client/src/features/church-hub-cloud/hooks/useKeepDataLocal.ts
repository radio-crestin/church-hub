import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { cloudBackupQueryKey } from '~/features/backup'
import { useToast } from '~/ui/toast'
import { keepDataOnThisComputer } from '../service/keepDataOnThisComputer'

/** Turns Church Hub Cloud off on this PC, then says how it went. */
export function useKeepDataLocal() {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: keepDataOnThisComputer,
    onSuccess: () =>
      showToast(t('sections.churchHubCloud.account.signedOut'), 'success'),
    onError: () =>
      showToast(t('sections.churchHubCloud.account.signOutFailed'), 'error'),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['sync'] })
      queryClient.invalidateQueries({ queryKey: cloudBackupQueryKey })
    },
  })
}
