import {
  useIsMutating,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useHasPermission } from '~/provider/permissions-provider'
import { useToast } from '~/ui/toast'
import { useMixChanges } from './useMixChanges'
import { useMixingConsole } from './useMixingConsole'
import { useUndoMixChange } from './useUndoMixChange'
import { MIX_CHANGES_QUERY_KEY, MIX_HISTORY_MUTATION_KEY } from '../constants'
import { useActiveMixerId } from '../mixers/hooks/useActiveMixerId'
import type { OwnWrite } from '../own-writes/ownWrites'
import { type HistoryWay, takenBackBy } from '../own-writes/takenBackBy'
import { useUnreadOwnWrites } from '../own-writes/useUnreadOwnWrites'
import type { MixChange } from '../types'
import { mixingErrorKey } from '../utils/mixingErrorKey'
import { nothingUndoneText } from '../utils/nothingUndoneText'
import { undoRedoTargets } from '../utils/undoRedoTargets'

/** One press, as the button was when pressed. */
interface HistoryPress {
  way: HistoryWay
  named: MixChange | null
  unread: OwnWrite[]
}

/**
 * Undo and Redo on the shared change log: each takes back a whole group (one
 * drag, one recalled mix). `isBehind`: a change just made here isn't in the
 * list yet; pressed then, Undo waits for it and takes that one back
 * (takenBackBy), never the older one the list still ends with. One press at
 * a time, whichever button or key it came from.
 */
export function useUndoRedo(enabled: boolean) {
  const queryClient = useQueryClient()
  const { t } = useTranslation('mixing')
  const { showToast } = useToast()
  const { mix } = useMixingConsole()
  const shown = useMixChanges(enabled).data?.pages[0]
  const unread = useUnreadOwnWrites(shown)
  const undoChange = useUndoMixChange()
  const scope = {
    mixerId: useActiveMixerId(),
    canSetup: useHasPermission('mixing.setup'),
  }
  const { undo, redo } = undoRedoTargets(shown?.changes ?? [], scope)
  const isBehind = unread.length > 0

  const press = useMutation({
    mutationKey: MIX_HISTORY_MUTATION_KEY,
    mutationFn: async ({ way, named, unread }: HistoryPress) => {
      const taken =
        named && unread.length === 0
          ? { groupId: named.groupId }
          : await takenBackBy(way, named, unread, scope)
      if ('groupId' in taken) {
        // What it can't undo, it says itself.
        await undoChange
          .mutateAsync({ target: { groupId: taken.groupId } })
          .catch(() => undefined)
        return
      }
      showToast(nothingUndoneText(way, taken, mix, t), 'info')
      await queryClient.invalidateQueries({ queryKey: MIX_CHANGES_QUERY_KEY })
    },
    onError: (error) => showToast(t(mixingErrorKey(error)), 'error'),
  })
  const isPending = useIsMutating({ mutationKey: MIX_HISTORY_MUTATION_KEY }) > 0
  const run = (way: HistoryWay, named: MixChange | null, canRun: boolean) => {
    const isBusy =
      queryClient.isMutating({ mutationKey: MIX_HISTORY_MUTATION_KEY }) > 0
    // A key pressed again meanwhile (the buttons are off): said, never kept for later.
    if (isBusy) showToast(t('changes.stillUndoing'), 'info')
    else if (canRun) press.mutate({ way, named, unread })
  }
  const canUndo = isBehind || undo !== null
  const canRedo = redo !== null
  return {
    undo,
    redo,
    isBehind,
    canUndo: canUndo && !isPending,
    canRedo: canRedo && !isPending,
    runUndo: () => run('undo', undo, canUndo),
    runRedo: () => run('redo', redo, canRedo),
  }
}
