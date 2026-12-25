import { useTranslation } from 'react-i18next'

import { BACKUP_CHECK_FAILED } from '../../backupCheckFailed'
import { useCloudBackupError } from '../../cloud/hooks'
import { CloudBackupRequestError } from '../../cloud/service/cloudBackup'
import type { BackupOutcome } from '../service/backupJob'

/** An ended backup or restore in words: what happened, and what to do about it. */
export function useBackupOutcomeText() {
  const { t } = useTranslation('settings')
  const explainCloud = useCloudBackupError()

  const whyFailed = ({ kind, target, error, errorDetails }: BackupOutcome) => {
    if (error === 'restart_needed') {
      return t('sections.backup.local.toast.restoreNeedsRestart')
    }
    if (error === BACKUP_CHECK_FAILED) {
      return t('sections.backup.toast.checkFailed')
    }
    if (error === 'insufficient_scope') {
      return t('sections.backup.toast.reconnectNeeded')
    }
    if (error === 'insufficient_drive_space') {
      return t('sections.backup.progress.reason.driveSpace')
    }
    if (target === 'cloud' && error && error !== 'restore_failed') {
      return explainCloud(new CloudBackupRequestError(error, errorDetails))
    }
    if (kind === 'restore') return t('sections.backup.progress.reason.restore')
    return t(
      target === 'local'
        ? 'sections.backup.progress.reason.local'
        : 'sections.backup.progress.reason.drive',
    )
  }

  return (outcome: BackupOutcome) => {
    const { kind, target, status, audioFailed } = outcome
    return {
      title: t(`sections.backup.progress.${status}.${kind}.${target}`),
      description:
        status === 'failed'
          ? whyFailed(outcome)
          : audioFailed
            ? t('sections.backup.progress.reason.audio')
            : undefined,
    }
  }
}
