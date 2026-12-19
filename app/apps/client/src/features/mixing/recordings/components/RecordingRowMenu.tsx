import { Download, FolderOpen, Pencil, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { ActionMenu, type ActionMenuItem } from '~/ui/menu'
import type { Recording } from '../types'
import { recordingName } from '../utils/recordingName'

interface RecordingRowMenuProps {
  recording: Recording
  onRename: () => void
  onExport: () => void
  onReveal: () => void
  onDelete: () => void
}

const icon = (Icon: typeof Pencil) => (
  <Icon strokeWidth={1.75} className="h-3.5 w-3.5" />
)

/** A row's actions: rename, export stems, show folder, delete (or cancel an import). */
export function RecordingRowMenu({
  recording,
  onRename,
  onExport,
  onReveal,
  onDelete,
}: RecordingRowMenuProps) {
  const { t } = useTranslation('mixing')
  const importing = recording.status === 'importing'
  const finished =
    recording.status === 'done' || recording.status === 'interrupted'
  const items: ActionMenuItem[] = [
    {
      id: 'rename',
      label: t('recordings.row.rename'),
      icon: icon(Pencil),
      onSelect: onRename,
      testId: 'mixing-recordings-menu-rename',
    },
    {
      id: 'export',
      label: t('recordings.row.export'),
      description: t('recordings.row.exportHint'),
      icon: icon(Download),
      onSelect: onExport,
      disabled: !finished,
    },
    {
      id: 'reveal',
      label: t('recordings.row.reveal'),
      icon: icon(FolderOpen),
      onSelect: onReveal,
    },
    {
      id: 'delete',
      label: importing
        ? t('recordings.row.cancelImport')
        : t('recordings.row.delete'),
      icon: icon(importing ? X : Trash2),
      onSelect: onDelete,
      disabled: recording.status === 'recording',
      testId: 'mixing-recordings-menu-delete',
    },
  ]
  return (
    <ActionMenu
      items={items}
      label={t('recordings.row.actions', {
        name: recordingName(recording, t),
      })}
      size="compact"
      testId={`mixing-recordings-menu-${recording.id}`}
    />
  )
}
