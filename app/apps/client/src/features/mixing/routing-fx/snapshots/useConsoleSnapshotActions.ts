import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import {
  deleteConsoleSnapshot,
  loadConsoleSnapshot,
  renameConsoleSnapshot,
  saveConsoleSnapshot,
  setConsoleSnapshotScope,
} from './consoleSnapshotsService'
import { useMixingMutation } from '../../hooks/useMixingMutation'
import { useUndoMixChange } from '../../hooks/useUndoMixChange'

/**
 * Loading, saving, renaming, scoping and deleting the console's own snapshots. A load
 * says what it changed, with Undo for its one change group; the dialogs ask
 * first, since the console replaces the live mix or the slot.
 */
export function useConsoleSnapshotActions() {
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const undo = useUndoMixChange()

  const load = useMixingMutation(async (slot: number) => {
    const result = await loadConsoleSnapshot(slot)
    const { groupId } = result
    showToast(
      groupId
        ? t('routingFx.snapshots.loaded', {
            name: result.name,
            count: result.changed,
          })
        : t('routingFx.snapshots.loadedSame', { name: result.name }),
      'success',
      groupId
        ? {
            action: {
              label: t('changes.undo'),
              onClick: () => undo.mutate({ target: { groupId } }),
            },
          }
        : undefined,
    )
    return result
  }, 'mixing-write')
  const save = useMixingMutation(
    ({ slot, name }: { slot: number; name: string }) =>
      saveConsoleSnapshot(slot, name),
    'mixing-write',
  )
  const rename = useMixingMutation(
    ({ slot, name }: { slot: number; name: string }) =>
      renameConsoleSnapshot(slot, name),
  )
  const scope = useMixingMutation(
    ({ slot, scope }: { slot: number; scope: string }) =>
      setConsoleSnapshotScope(slot, scope),
  )
  const remove = useMixingMutation(
    (slot: number) => deleteConsoleSnapshot(slot),
    'mixing-write',
  )
  return { load, save, rename, scope, remove }
}
