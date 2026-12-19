import { Loader2, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { PhoneMenuButton } from '~/ui/layout/phone-menu-button'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast'
import { SongEditorBody } from './song-editor/SongEditorBody'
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
  const { song, draft, update, isLoading, isDirty, save, isSaving } =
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
      <header
        data-testid="song-editor-header"
        className="touch-targets sticky top-0 z-20 -mx-3 -mt-2 flex shrink-0 items-center gap-2 bg-app px-3 pb-2 pt-2 sm:-mx-4 sm:px-4 md:-mx-6 md:-mt-3 md:px-6 md:pt-3 lg:static lg:m-0 lg:p-0"
      >
        <PhoneMenuButton />
        <h1
          data-testid="song-editor-title"
          className="min-w-0 flex-1 truncate text-xl font-bold text-fg lg:text-2xl"
        >
          {isLoading ? (
            <span className="inline-block h-7 w-48 animate-pulse rounded bg-field" />
          ) : (
            draft.title ||
            t(isNew ? 'actions.create' : 'editor.titlePlaceholder')
          )}
        </h1>
        {!isNew && (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            disabled={deleteSong.isPending || isLoading}
            data-testid="song-editor-delete"
            title={t('songs:actions.delete')}
            aria-label={t('songs:actions.delete')}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-label transition-colors hover:bg-hover hover:text-fg disabled:opacity-50"
          >
            <Trash2 size={16} strokeWidth={1.5} />
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          data-testid="song-editor-cancel"
          className="inline-flex h-8 shrink-0 items-center rounded-lg bg-raised px-3 text-sm font-medium text-fg shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover disabled:opacity-50"
        >
          {t('common:buttons.cancel')}
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={isSaving}
          data-testid="song-editor-save"
          title={`${t('common:buttons.save')} (Ctrl+S)`}
          className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-medium text-white transition-colors hover:bg-primary/90 disabled:opacity-50"
        >
          {isSaving && <Loader2 size={16} className="animate-spin" />}
          {t('common:buttons.save')}
        </button>
      </header>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-fg" />
        </div>
      ) : (
        <SongEditorBody
          songId={songId}
          draft={draft}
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
