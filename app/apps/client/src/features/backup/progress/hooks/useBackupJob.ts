import { useQuery } from '@tanstack/react-query'

import { usePermissions } from '~/provider/permissions-provider'
import {
  BACKUP_JOB_QUERY_KEY,
  type BackupKind,
  type BackupTarget,
  getBackupJob,
} from '../service/backupJob'

/**
 * The backup or restore under way on the server, wherever it was started:
 * read once, then kept fresh by the socket (backup_job). Only for who may
 * back up.
 */
export function useBackupJob() {
  const { hasPermission } = usePermissions()
  const { data } = useQuery({
    queryKey: BACKUP_JOB_QUERY_KEY,
    queryFn: getBackupJob,
    enabled: hasPermission('settings.edit'),
    staleTime: Number.POSITIVE_INFINITY,
  })
  const running = data?.status === 'running' ? data : null
  return {
    job: data,
    running,
    isRunning: (kind: BackupKind, target: BackupTarget) =>
      running?.kind === kind && running.target === target,
  }
}
