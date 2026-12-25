import { useNavigate } from '@tanstack/react-router'
import {
  ArchiveRestore,
  CircleCheck,
  RotateCcw,
  Settings2,
  TriangleAlert,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { isLocalhost } from '~/config'
import { NotificationAction } from '~/features/notifications/components/NotificationAction'
import { NotificationShell } from '~/features/notifications/components/NotificationShell'
import type { AppNotification } from '~/features/notifications/service/notificationsApi'
import { useBackupJob } from '../hooks/useBackupJob'
import { useBackupOutcomeText } from '../hooks/useBackupOutcomeText'
import { useRetryBackup } from '../hooks/useRetryBackup'
import type { BackupOutcome } from '../service/backupJob'

interface BackupOutcomeNotificationProps {
  notification: AppNotification
  isNew: boolean
  onClose?: () => void
  closeLabel?: string
  /** After the user opened or did something from it. */
  onActed?: () => void
}

/**
 * How a backup or a restore ended. A failed one says why and what to do: try
 * the backup again from here, or open the Backup page (a restore is chosen
 * and confirmed there). Both only on the church's computer, as backups are.
 */
export function BackupOutcomeNotification({
  notification,
  isNew,
  onClose,
  closeLabel,
  onActed,
}: BackupOutcomeNotificationProps) {
  const { t } = useTranslation('settings')
  const navigate = useNavigate()
  const { running } = useBackupJob()
  const outcome = notification.data as BackupOutcome
  const retry = useRetryBackup(outcome.target)
  const { title, description } = useBackupOutcomeText()(outcome)
  const failed = outcome.status === 'failed'

  return (
    <NotificationShell
      testId={`notification-backup-${outcome.status}`}
      icon={
        failed
          ? TriangleAlert
          : outcome.kind === 'restore'
            ? ArchiveRestore
            : CircleCheck
      }
      tone={failed || outcome.audioFailed ? 'attention' : 'neutral'}
      title={title}
      description={description}
      createdAt={notification.createdAt}
      isNew={isNew}
      onClose={onClose}
      closeLabel={closeLabel}
      actions={
        failed &&
        isLocalhost() && (
          <>
            {outcome.kind === 'backup' && (
              <NotificationAction
                primary
                icon={RotateCcw}
                disabled={running !== null}
                onClick={() => {
                  retry.mutate()
                  onActed?.()
                }}
                testId="notification-backup-retry"
              >
                {t('sections.backup.progress.retry')}
              </NotificationAction>
            )}
            <NotificationAction
              icon={Settings2}
              onClick={() => {
                onActed?.()
                void navigate({ to: '/settings/backup' })
              }}
              testId="notification-backup-open"
            >
              {t('sections.backup.progress.open')}
            </NotificationAction>
          </>
        )
      }
    />
  )
}
