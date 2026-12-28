import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

import { useToast } from '~/ui/toast'
import { MIX_CHANGES_QUERY_KEY } from '../constants'
import { MixingRequestError } from '../service/MixingRequestError'
import { undoMixChange } from '../service/undoMixChange'
import type { UndoResult } from '../types'
import { mixingErrorKey } from '../utils/mixingErrorKey'

type UndoTarget = { changeId: number } | { groupId: string }

function refusalOf(error: unknown): UndoResult | null {
  if (!(error instanceof MixingRequestError) || error.status !== 409) {
    return null
  }
  const data = error.data as UndoResult | undefined
  return data?.refused?.length ? data : null
}

/**
 * Undoes a change or a group of them. When the mixer has moved since, it says
 * so and offers to undo anyway; a partial undo says what was left.
 */
export function useUndoMixChange() {
  const queryClient = useQueryClient()
  const { showToast } = useToast()
  const { t } = useTranslation('mixing')

  const undo = useMutation({
    mutationFn: ({ target, force }: { target: UndoTarget; force?: boolean }) =>
      undoMixChange(target, force),
    onSuccess: (result) => {
      if (result.refused.length > 0) {
        showToast(
          t('changes.partlyUndone', { count: result.refused.length }),
          'info',
        )
      }
    },
    onError: (error, variables) => {
      const refused = refusalOf(error)
      if (!refused) {
        showToast(t(mixingErrorKey(error)), 'error')
        return
      }
      const reasons = refused.refused.map((refusal) => refusal.reason)
      const movedSince = reasons.includes('changed_since')
      const otherMixer = reasons.includes('other_mixer')
      showToast(
        t(
          movedSince
            ? 'changes.changedSince'
            : otherMixer
              ? 'changes.otherMixer'
              : reasons.includes('mixer_removed')
                ? 'changes.mixerRemoved'
                : 'changes.notUndoable',
        ),
        'error',
        movedSince
          ? {
              action: {
                label: t('changes.undoAnyway'),
                onClick: () => undo.mutate({ ...variables, force: true }),
              },
            }
          : undefined,
      )
    },
    // The console's values come back over /ws; only the log decides what Undo takes next.
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: MIX_CHANGES_QUERY_KEY }),
  })
  return undo
}
