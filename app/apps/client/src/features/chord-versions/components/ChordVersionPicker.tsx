import { Guitar } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSong } from '~/features/songs/hooks/useSong'
import { usePermissions } from '~/provider/permissions-provider'
import { IconMenu } from '~/ui/menu'
import { ConfirmModal } from '~/ui/modal'
import { useToast } from '~/ui/toast/useToast'
import { ChordVersionEditorDialog } from './ChordVersionEditorDialog'
import { type ChordVersionAction, ChordVersionMenu } from './ChordVersionMenu'
import { ChordVersionNameDialog } from './ChordVersionNameDialog'
import { useChordVersionActions } from '../hooks/useChordVersionActions'
import { useChordVersions } from '../hooks/useChordVersions'

interface ChordVersionPickerProps {
  songId: number
  /** Which way the menu opens: up from the row under a preview, down from a header. */
  placement?: 'up' | 'down'
  /** Which edge of the button the menu lines up with. */
  align?: 'start' | 'end'
}

/**
 * The chords this user sees for a song: an icon button beside its preview's
 * screen button that opens their pick (the default chords or any version),
 * new versions, and the owner's and song editors' actions. It stands out
 * while they see a version instead of the default. Their pick is remembered;
 * for the one presenting, it is what the screens show. Hidden without a
 * signed-in user.
 */
export function ChordVersionPicker({
  songId,
  placement = 'down',
  align = 'end',
}: ChordVersionPickerProps) {
  const { t } = useTranslation('songs')
  const { showToast } = useToast()
  const { userId, hasPermission } = usePermissions()
  const { versions, current, pickedChords } = useChordVersions(
    userId ? songId : null,
  )
  const { data: song } = useSong(userId ? songId : null)
  const actions = useChordVersionActions(songId)
  const [action, setAction] = useState<ChordVersionAction | null>(null)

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
    <>
      <IconMenu
        icon={Guitar}
        label={t('chordVersions.chip', { name })}
        menuLabel={t('chordVersions.label')}
        testId="chord-version-picker"
        value={current?.id ?? 'default'}
        marked={current !== null}
        prefer={placement}
        align={align}
        sheetOnPhone
        widthClass="w-72"
      >
        {(closeMenu) => (
          <ChordVersionMenu
            versions={versions}
            current={current}
            userId={userId}
            canMakeDefault={hasPermission('songs.edit')}
            onChoose={(id) => {
              closeMenu()
              if (id !== (current?.id ?? null)) {
                void run(() => actions.choose.mutateAsync(id))
              }
            }}
            onAction={(next) => {
              closeMenu()
              setAction(next)
            }}
          />
        )}
      </IconMenu>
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
    </>
  )
}
