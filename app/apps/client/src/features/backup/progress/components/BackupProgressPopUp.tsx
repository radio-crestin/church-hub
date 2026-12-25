import { useLocation } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { BackupProgress } from './BackupProgress'
import { useBackupJob } from '../hooks/useBackupJob'
import { useReloadAfterRestore } from '../hooks/useReloadAfterRestore'

/**
 * The backup under way, in the corner of every page of the app until it
 * ends. Closed, it stays closed for that backup until this window reloads;
 * the notifications page, which has it on top, goes on showing it. Also
 * where a window learns a restore replaced what it shows.
 */
export function BackupProgressPopUp() {
  const { t } = useTranslation('notifications')
  const { pathname } = useLocation()
  const { job, running } = useBackupJob()
  useReloadAfterRestore(job)
  const [closedId, setClosedId] = useState<string | null>(null)
  if (!running || running.id === closedId) return null
  if (pathname === '/notifications') return null

  return (
    <div
      data-testid="backup-progress-popup"
      className="rounded-[10px] bg-panel shadow-popover"
    >
      <BackupProgress
        job={running}
        onClose={() => setClosedId(running.id)}
        closeLabel={t('close')}
      />
    </div>
  )
}
