import { ArchiveRestore, CloudUpload, HardDriveDownload } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { NotificationShell } from '~/features/notifications/components/NotificationShell'
import { formatFileSize } from '~/utils/formatFileSize'
import type { BackupJob } from '../service/backupJob'

interface BackupProgressProps {
  job: BackupJob
  /** Hides it on this screen; the backup goes on. */
  onClose?: () => void
  closeLabel?: string
}

/** The backup or restore under way: what it does now, and how far it is. */
export function BackupProgress({
  job,
  onClose,
  closeLabel,
}: BackupProgressProps) {
  const { t, i18n } = useTranslation('settings')
  const { kind, target, step, percent, bytes } = job
  const size = (value: number) => formatFileSize(value, i18n.language)
  const title = t(`sections.backup.progress.running.${kind}.${target}`)
  const doing = t(`sections.backup.progress.step.${step}`)

  return (
    <NotificationShell
      testId="backup-progress"
      icon={
        kind === 'restore'
          ? ArchiveRestore
          : target === 'local'
            ? HardDriveDownload
            : CloudUpload
      }
      tone="neutral"
      title={title}
      description={
        bytes?.total
          ? t('sections.backup.progress.bytes', {
              doing,
              done: size(bytes.done),
              total: size(bytes.total),
            })
          : doing
      }
      onClose={onClose}
      closeLabel={closeLabel}
    >
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-label={title}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 flex-1 overflow-hidden rounded-full bg-field"
        >
          <div
            className="h-full origin-left rounded-full bg-primary transition-transform duration-300 ease-out motion-reduce:transition-none"
            style={{ transform: `scaleX(${percent / 100})` }}
          />
        </div>
        <span className="w-9 text-right text-xs text-fg-label tabular-nums">
          {percent}%
        </span>
      </div>
    </NotificationShell>
  )
}
