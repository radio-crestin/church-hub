import { useHasPermission } from '~/provider/permissions-provider'
import { useMixChanges } from './useMixChanges'
import { useUndoMixChange } from './useUndoMixChange'
import { useActiveMixerId } from '../mixers/hooks/useActiveMixerId'
import { undoRedoTargets } from '../utils/undoRedoTargets'

/** Undo and Redo on the shared change log: each takes back a whole group (one drag, one recalled mix). */
export function useUndoRedo(enabled: boolean) {
  const changes = useMixChanges(enabled)
  const undoChange = useUndoMixChange()
  const mixerId = useActiveMixerId()
  const canSetup = useHasPermission('mixing.setup')
  const { undo, redo } = undoRedoTargets(
    changes.data?.pages[0]?.changes ?? [],
    { mixerId, canSetup },
  )
  const run = (change: typeof undo) => {
    if (change && !undoChange.isPending) {
      undoChange.mutate({ target: { groupId: change.groupId } })
    }
  }
  return {
    undo,
    redo,
    isPending: undoChange.isPending,
    runUndo: () => run(undo),
    runRedo: () => run(redo),
  }
}
