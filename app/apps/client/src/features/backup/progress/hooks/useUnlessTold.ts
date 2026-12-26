import { useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

import {
  BACKUP_JOB_QUERY_KEY,
  type BackupKind,
  type BackupTarget,
  getBackupJob,
} from '../service/backupJob'

/**
 * Says a failed request's reason (`say`) unless the notifications already
 * do: once the server took the job on, they show how it goes and ends, even
 * when only this page's wait for the answer gave up. What was refused
 * before (no folder, signed out, no server) has only this.
 */
export function useUnlessTold() {
  const queryClient = useQueryClient()
  return useCallback(
    async (kind: BackupKind, target: BackupTarget, say: () => void) => {
      const job = await queryClient
        .fetchQuery({ queryKey: BACKUP_JOB_QUERY_KEY, queryFn: getBackupJob })
        .catch(() => null)
      const isTold =
        job?.kind === kind && job.target === target && job.status !== 'done'
      if (!isTold) say()
    },
    [queryClient],
  )
}
