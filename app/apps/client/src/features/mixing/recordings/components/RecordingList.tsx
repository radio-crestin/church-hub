import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { RecordingRow } from './RecordingRow'
import { RecordingRowMenu } from './RecordingRowMenu'
import { RenameField } from './RenameField'
import { ToolError } from './ToolError'
import { useRecordingAction } from '../hooks/useRecordingAction'
import { useShowRecordingFolder } from '../hooks/useShowRecordingFolder'
import type { PlaybackState, Recording } from '../types'
import { recordingName } from '../utils/recordingName'

interface RecordingListProps {
  recordings: Recording[]
  selectedId: string | undefined
  /** What plays through the console now. */
  playing: PlaybackState | null
  onSelect: (id: string) => void
  canControl: boolean
}

/**
 * The recordings, newest first. Selecting a row opens it in the player; its
 * menu renames, exports stems, shows the folder or deletes. Only deleting
 * asks first: it can't be undone.
 */
export function RecordingList({
  recordings,
  selectedId,
  playing,
  onSelect,
  canControl,
}: RecordingListProps) {
  const { t } = useTranslation('mixing')
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<Recording | null>(null)
  const [exported, setExported] = useState<string | null>(null)
  const rename = useRecordingAction<{ recordingId: string; name: string }>(
    'recording_update',
  )
  const remove = useRecordingAction<{ recordingId: string }>('recording_delete')
  const exportStems = useRecordingAction<
    { recordingId: string },
    { folder: string }
  >('recording_export_stems')
  const showFolder = useShowRecordingFolder()

  const confirmDelete = () => {
    if (!deleting) return
    remove.mutate(
      { recordingId: deleting.id },
      { onSettled: () => setDeleting(null) },
    )
  }
  const cancelsImport = deleting?.status === 'importing'

  return (
    <>
      <ul
        aria-label={t('recordings.listLabel')}
        data-testid="mixing-recordings-list"
        className="flex flex-col gap-0.5"
      >
        {recordings.map((recording) => (
          <RecordingRow
            key={recording.id}
            recording={recording}
            selected={recording.id === selectedId}
            playback={
              playing?.recordingId === recording.id ? playing.status : undefined
            }
            onSelect={() => onSelect(recording.id)}
            renaming={
              renaming === recording.id && (
                <RenameField
                  name={recordingName(recording, t)}
                  onCancel={() => setRenaming(null)}
                  onSave={(name) => {
                    setRenaming(null)
                    rename.mutate({ recordingId: recording.id, name })
                  }}
                />
              )
            }
            menu={
              canControl && (
                <RecordingRowMenu
                  recording={recording}
                  onRename={() => setRenaming(recording.id)}
                  onExport={() =>
                    exportStems.mutate(
                      { recordingId: recording.id },
                      { onSuccess: ({ folder }) => setExported(folder) },
                    )
                  }
                  onReveal={() => showFolder.mutate(recording.id)}
                  onDelete={() => setDeleting(recording)}
                />
              )
            }
          />
        ))}
      </ul>
      {exported && (
        <p role="status" className="px-3 text-sm text-fg-hint">
          {t('recordings.row.exported', { folder: exported })}
        </p>
      )}
      <div className="px-3">
        <ToolError
          error={
            rename.error ??
            remove.error ??
            exportStems.error ??
            showFolder.error
          }
        />
      </div>
      <ConfirmModal
        isOpen={deleting !== null}
        title={
          cancelsImport
            ? t('recordings.cancelImport.title')
            : t('recordings.delete.title')
        }
        message={
          cancelsImport
            ? t('recordings.cancelImport.message', { name: deleting?.name })
            : t('recordings.delete.message', { name: deleting?.name })
        }
        confirmLabel={
          cancelsImport
            ? t('recordings.cancelImport.confirm')
            : t('recordings.delete.confirm')
        }
        variant="danger"
        isLoading={remove.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
        testId="mixing-recordings-delete-confirm"
      />
    </>
  )
}
