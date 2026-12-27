import { Loader2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { SongEditorBody } from './song-editor/SongEditorBody'
import { SongEditorHeader } from './song-editor/SongEditorHeader'
import type { SongEditorMode } from './song-editor/SongEditorModeSwitch'
import { UnsavedChangesModal } from './UnsavedChangesModal'
import { useDeleteSong } from '../hooks/useDeleteSong'
import { useSongDraft } from '../hooks/useSongDraft'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'

interface SongEditorProps {
  /** The song to edit, or null for a new one. */
  songId: number | null
  initialMode: SongEditorMode
  /** Leave the editor: the song page, or the list for a new song. */
  onClose: () => void
  /** A new song was stored for the first time: leave the editor for it. */
  onCreated: (songId: number) => void
  /** The song was deleted. */
  onDeleted: () => void
}

/**
 * The song editor as a page, opened by the song page's Edit button: the
 * editor (`SongEditorBody`) under a bar with Delete, Cancel and Save. Nothing
 * is stored until Save (or Ctrl/Cmd+S), which also closes the editor — with
 * no changes it only closes it, as a confirmation. Cancel closes it without
 * storing, asking first when there are changes.
 */
export function SongEditor({
  songId,
  initialMode,
  onClose,
  onCreated,
  onDeleted,
}: SongEditorProps) {
  const { t } = useTranslation(['songs', 'common'])
  const { showToast } = useToast()
  const { song, draft, loads, update, isLoading, isDirty, save, isSaving } =
    useSongDraft(songId)
  const deleteSong = useDeleteSong()
  const [mode, setMode] = useState<SongEditorMode>(initialMode)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // Save closes the editor once its result has cleared the unsaved state, or
  // the move itself would be stopped as leaving unsaved. Holds the song's id
  // when the save created it.
  const [leaveAfterSave, setLeaveAfterSave] = useState<{
    createdId: number | null
  } | null>(null)

  const handleSave = useCallback(async () => {
    if (isSaving || isLoading) return
    if (!isDirty) {
      onClose()
      return
    }
    if (!draft.title.trim()) {
      showToast(t('songs:messages.titleRequired'), 'error')
      return
    }
    const stored = await save()
    if (!stored) return
    showToast(t('songs:messages.saved'), 'success')
    setLeaveAfterSave({ createdId: songId === null ? stored.id : null })
  }, [
    isSaving,
    isLoading,
    draft.title,
    isDirty,
    onClose,
    save,
    showToast,
    t,
    songId,
  ])

  useEffect(() => {
    if (leaveAfterSave === null || isDirty) return
    setLeaveAfterSave(null)
    if (leaveAfterSave.createdId === null) onClose()
    else onCreated(leaveAfterSave.createdId)
  }, [leaveAfterSave, isDirty, onClose, onCreated])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void handleSave()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [handleSave])

  const guard = useUnsavedChangesGuard({
    isDirty: isDirty && !isLoading && leaveAfterSave === null,
  })

  const handleDelete = async () => {
    if (songId === null) return
    setConfirmDelete(false)
    if (await deleteSong.mutateAsync(songId)) {
      showToast(t('songs:messages.deleted'), 'success')
      onDeleted()
    } else {
      showToast(t('songs:messages.error'), 'error')
    }
  }

  const isNew = songId === null

  return (
    <div
      data-testid="song-editor"
      className="flex h-full flex-col gap-3 lg:h-[calc(100vh-3rem)] lg:overflow-hidden"
    >
      <SongEditorHeader
        title={
          isLoading
            ? null
            : draft.title ||
              t(isNew ? 'actions.create' : 'editor.titlePlaceholder')
        }
        onDelete={isNew ? undefined : () => setConfirmDelete(true)}
        canDelete={!deleteSong.isPending && !isLoading}
        onCancel={() => guard.close(onClose)}
        onSave={() => void handleSave()}
        isSaving={isSaving}
      />

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-fg" />
        </div>
      ) : (
        <SongEditorBody
          songId={songId}
          draft={draft}
          loads={loads}
          onChange={update}
          mode={mode}
          onModeChange={setMode}
          isNew={isNew}
          presentationCount={song?.presentationCount}
          lastManualEdit={song?.lastManualEdit}
        />
      )}

      <ConfirmModal
        isOpen={confirmDelete}
        title={t('songs:modal.deleteTitle')}
        message={t('songs:modal.deleteMessage')}
        confirmLabel={t('songs:actions.delete')}
        cancelLabel={t('common:buttons.cancel')}
        onConfirm={() => void handleDelete()}
        onCancel={() => setConfirmDelete(false)}
        variant="danger"
      />
      <UnsavedChangesModal
        isOpen={guard.showModal}
        onDiscard={guard.handleDiscard}
        onCancel={guard.handleCancel}
      />
    </div>
  )
}
