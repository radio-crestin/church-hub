import { useQuery } from '@tanstack/react-query'

import { LocalBackupPanel } from './LocalBackupPanel'
import { getBackupStatus } from '../service'

/**
 * Backups on this computer or an external drive, on their own: they need no
 * Google account. Reads the same backup status as the Drive card.
 */
export function LocalBackups() {
  const { data: status, isLoading } = useQuery({
    queryKey: ['backup', 'status'],
    queryFn: getBackupStatus,
    staleTime: 60 * 1000,
  })

  return (
    <LocalBackupPanel
      localBackupPath={status?.localBackupPath ?? null}
      lastLocalBackupAt={status?.lastLocalBackupAt ?? null}
      isLoading={isLoading}
    />
  )
}
