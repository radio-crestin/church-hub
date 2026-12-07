import { Cloud } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { formatFileSize } from '~/utils/formatFileSize'
import { CLOUD_BACKUP_RETENTION_DAYS } from '../cloudBackupPlan'
import { useCloudBackupAction, useCloudBackupError } from '../hooks'
import {
  type CloudBackupUsage,
  deleteAllCloudBackups,
} from '../service/cloudBackup'

/**
 * Cloud backups are on: the free storage used, how long a backup is kept,
 * and deleting every cloud backup (confirmed first), which turns cloud
 * backups off while cloud sync stays on. Signing out is the Church Hub
 * Cloud account's (CloudAccountBar).
 */
export function CloudBackupStorage({
  usage,
}: {
  usage: CloudBackupUsage | undefined
}) {
  const { t, i18n } = useTranslation('settings')
  const { showToast } = useToast()
  const explain = useCloudBackupError()
  const deleteAll = useCloudBackupAction(deleteAllCloudBackups)
  const [confirming, setConfirming] = useState(false)

  const confirm = () =>
    deleteAll.mutate(undefined, {
      onSuccess: () =>
        showToast(t('sections.backup.cloud.toast.deletedAll'), 'success'),
      onError: (error) => showToast(explain(error), 'error'),
      onSettled: () => setConfirming(false),
    })

  return (
    <div className="rounded-xl border border-line p-4">
      <div className="flex min-w-0 items-start gap-3">
        <Cloud strokeWidth={1.5} className="mt-0.5 h-5 w-5 shrink-0 text-ok" />
        <div className="min-w-0">
          <h4 className="text-sm font-medium text-fg">
            {t('sections.backup.cloud.on')}
          </h4>
          {usage && (
            <p className="mt-0.5 text-xs text-fg-hint tabular-nums">
              {t('sections.backup.cloud.usage', {
                used: formatFileSize(usage.usedBytes, i18n.language),
                total: formatFileSize(usage.quotaBytes, i18n.language),
              })}
            </p>
          )}
          <p className="mt-0.5 text-xs text-fg-hint">
            {t('sections.backup.cloud.retention', {
              days: usage?.retentionDays ?? CLOUD_BACKUP_RETENTION_DAYS,
            })}
          </p>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={deleteAll.isPending}
            className="mt-2 rounded-lg py-1 text-xs text-fg-label underline underline-offset-2 hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 max-md:min-h-11"
            data-testid="cloud-backup-delete-account"
          >
            {t('sections.backup.cloud.deleteAccount.button')}
          </button>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirming}
        title={t('sections.backup.cloud.deleteAccount.title')}
        message={t('sections.backup.cloud.deleteAccount.message')}
        confirmLabel={t('sections.backup.cloud.deleteAccount.confirm')}
        variant="danger"
        isLoading={deleteAll.isPending}
        onConfirm={confirm}
        onCancel={() => setConfirming(false)}
        testId="cloud-backup-delete-modal"
      />
    </div>
  )
}
