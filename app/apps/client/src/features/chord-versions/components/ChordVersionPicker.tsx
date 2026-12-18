import { ChevronDown, Guitar } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSong } from '~/features/songs/hooks/useSong'
import { useCloseOnEscape } from '~/hooks/useCloseOnEscape'
import { useMenuArrowKeys } from '~/hooks/useMenuArrowKeys'
import { usePermissions } from '~/provider/permissions-provider'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast/useToast'
import { ChordVersionEditorDialog } from './ChordVersionEditorDialog'
import { type ChordVersionAction, ChordVersionMenu } from './ChordVersionMenu'
import { ChordVersionNameDialog } from './ChordVersionNameDialog'
import { useChordVersionActions } from '../hooks/useChordVersionActions'
import { useChordVersions } from '../hooks/useChordVersions'

interface ChordVersionPickerProps {
  songId: number
  /** Which way the menu opens from the chip. */
  placement?: 'up' | 'down'
}

/**
 * The chords this user sees for a song: a quiet chip above its preview that
 * opens their pick (the default chords or any version), new versions, and
 * the owner's and song editors' actions. Their pick is remembered; for the
 * one presenting, it is what the screens show. Hidden without a signed-in user.
 */
export function ChordVersionPicker({
  songId,
  placement = 'down',
}: ChordVersionPickerProps) {
  const { t } = useTranslation('songs')
  const { showToast } = useToast()
  const { userId, hasPermission } = usePermissions()
  const { versions, current, pickedChords } = useChordVersions(
    userId ? songId : null,
  )
  const { data: song } = useSong(userId ? songId : null)
  const actions = useChordVersionActions(songId)
  const [open, setOpen] = useState(false)
  const [action, setAction] = useState<ChordVersionAction | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])
  useCloseOnEscape(open, () => setOpen(false))
  useMenuArrowKeys(open, menuRef)

  if (!userId) return null

  const name = current?.name ?? t('chordVersions.default')
  const close = () => setAction(null)
  const run = async (work: () => Promise<unknown>, done?: string) => {
    try {
      await work()
      close()
      if (done) showToast(done, 'success')
    } catch {
      showToast(t('chordVersions.error'), 'error')
    }
  }

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        data-testid="chord-version-picker"
        data-value={current?.id ?? 'default'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t('chordVersions.chip', { name })}
        onClick={() => setOpen((value) => !value)}
        className={`flex h-11 md:h-8 max-w-full items-center gap-1.5 rounded-lg px-2.5 text-sm text-fg-label transition-colors hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-focus ${
          open ? 'bg-selected text-fg' : 'bg-field'
        }`}
      >
        <Guitar size={14} strokeWidth={1.5} aria-hidden className="shrink-0" />
        <span className="min-w-0 truncate">{name}</span>
        <ChevronDown
          size={14}
          strokeWidth={1.5}
          aria-hidden
          className="shrink-0 text-fg-hint"
        />
      </button>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          aria-label={t('chordVersions.label')}
          // On a phone a sheet at the bottom, in thumb's reach and never cut
          // off by the pinned preview it opens from.
          className={`fixed inset-x-2 bottom-2 z-50 max-h-[70vh] overflow-y-auto rounded-[10px] border border-line bg-panel p-1 shadow-popover md:absolute md:inset-x-auto md:bottom-auto md:left-0 md:z-30 md:w-72 ${
            placement === 'up'
              ? 'md:bottom-full md:mb-2'
              : 'md:top-full md:mt-2'
          }`}
        >
          <ChordVersionMenu
            versions={versions}
            current={current}
            userId={userId}
            canMakeDefault={hasPermission('songs.edit')}
            onChoose={(id) => {
              setOpen(false)
              if (id !== (current?.id ?? null)) {
                void run(() => actions.choose.mutateAsync(id))
              }
            }}
            onAction={(next) => {
              setOpen(false)
              setAction(next)
            }}
          />
        </div>
      )}

      <ChordVersionNameDialog
        isOpen={action === 'new' || (action === 'rename' && current !== null)}
        title={t(
          action === 'rename'
            ? 'chordVersions.renameTitle'
            : 'chordVersions.newTitle',
        )}
        message={action === 'rename' ? '' : t('chordVersions.newMessage')}
        confirmLabel={t(
          action === 'rename' ? 'chordVersions.save' : 'chordVersions.create',
        )}
        initialName={action === 'rename' ? current?.name : ''}
        isLoading={actions.create.isPending || actions.rename.isPending}
        onConfirm={(newName) =>
          action === 'rename' && current
            ? run(() =>
                actions.rename.mutateAsync({ id: current.id, name: newName }),
              )
            : run(() =>
                actions.create.mutateAsync({
                  name: newName,
                  chordsBySlideId: pickedChords ?? undefined,
                }),
              )
        }
        onCancel={close}
      />
      <ConfirmModal
        isOpen={action === 'delete' && current !== null}
        title={t('chordVersions.deleteTitle', { name })}
        message={t('chordVersions.deleteMessage')}
        confirmLabel={t('chordVersions.delete')}
        variant="danger"
        isLoading={actions.remove.isPending}
        testId="chord-version-delete-dialog"
        onConfirm={() =>
          current && run(() => actions.remove.mutateAsync(current.id))
        }
        onCancel={close}
      />
      <ConfirmModal
        isOpen={action === 'makeDefault' && current !== null}
        title={t('chordVersions.makeDefaultTitle', { name })}
        message={t('chordVersions.makeDefaultMessage')}
        confirmLabel={t('chordVersions.makeDefault')}
        isLoading={actions.makeDefault.isPending}
        testId="chord-version-make-default-dialog"
        onConfirm={() =>
          current &&
          run(
            () => actions.makeDefault.mutateAsync(current.id),
            t('chordVersions.madeDefault'),
          )
        }
        onCancel={close}
      />
      {action === 'edit' && current && song && (
        <ChordVersionEditorDialog
          version={current}
          slides={song.slides}
          onSlideChordsChange={(slideId, chords) =>
            actions.setSlideChords.mutate(
              { id: current.id, slideId, chords },
              {
                onError: () => showToast(t('chordVersions.error'), 'error'),
              },
            )
          }
          onClose={close}
        />
      )}
    </div>
  )
}
