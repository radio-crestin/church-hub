import { useMutation } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { useUnlessTold } from './useUnlessTold'
import { backUpToCloudNow } from '../../cloud/service/cloudBackup'
import { backupNow, localBackupNow } from '../../service'
import type { BackupTarget } from '../service/backupJob'

/** Each kind's "Back up now", failing by throwing. */
const BACK_UP: Record<BackupTarget, () => Promise<unknown>> = {
  cloud: backUpToCloudNow,
  drive: () => backupNow().then(orThrow),
  local: () => localBackupNow().then(orThrow),
}

function orThrow(result: { success: boolean; error?: string }) {
  if (!result.success) throw new Error(result.error)
}

/** "Try again" on a failed backup: the notifications show how it goes. */
export function useRetryBackup(target: BackupTarget) {
  const { t } = useTranslation('settings')
  const { showToast } = useToast()
  const unlessTold = useUnlessTold()
  return useMutation({
    mutationFn: BACK_UP[target],
    onError: () =>
      unlessTold('backup', target, () =>
        showToast(
          t(`sections.backup.progress.failed.backup.${target}`),
          'error',
        ),
      ),
  })
}
