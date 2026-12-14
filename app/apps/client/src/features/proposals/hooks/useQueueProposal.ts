import { useCallback } from 'react'

import { useAddItemToSchedule } from '~/features/schedules/hooks/useAddItemToSchedule'
import type { AddToScheduleInput } from '~/features/schedules/types'
import { useControlRoomAddTarget } from './useControlRoomAddTarget'
import { useProposalMutations } from './useProposalMutations'
import type { Proposal } from '../types'

function scheduleInput(proposal: Proposal): AddToScheduleInput {
  const { target } = proposal
  if (target.kind === 'song') return { songId: target.songId }
  const { kind: _kind, ...biblePassage } = target
  return { biblePassage }
}

/**
 * "Add to the queue / program": the proposal goes into what the control room
 * runs, after the step on the screens, then is marked queued.
 */
export function useQueueProposal() {
  const addTarget = useControlRoomAddTarget()
  const addItem = useAddItemToSchedule()
  const { accept } = useProposalMutations()

  const queue = useCallback(
    async (proposal: Proposal) => {
      if (!addTarget) return
      const added = await addItem.mutateAsync({
        scheduleId: addTarget.scheduleId,
        input: {
          ...scheduleInput(proposal),
          afterItemId: addTarget.afterItemId,
        },
      })
      if (!added.success) throw new Error(added.error ?? 'Not added')
      await accept.mutateAsync({ id: proposal.id, outcome: 'queued' })
    },
    [addTarget, addItem, accept],
  )

  return {
    queue: addTarget ? queue : null,
    isPending: addItem.isPending || accept.isPending,
  }
}
