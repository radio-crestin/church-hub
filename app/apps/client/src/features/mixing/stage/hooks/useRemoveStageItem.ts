import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { Stage, StageMic, StageSource } from '../types'

/** What was removed, with who stood at it: what Undo puts back. */
export type Removed =
  | { kind: 'mic'; item: StageMic; performerId?: string }
  | { kind: 'source'; item: StageSource; performerId?: string }

/** Removes a mic or a source at once, and keeps it so Undo can put it back (no confirm). */
export function useRemoveStageItem(stage: Stage | undefined) {
  const queryClient = useQueryClient()
  const [removed, setRemoved] = useState<Removed | null>(null)
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: agentQueryKey('stage') })
  const remove = useMutation({
    mutationFn: async (target: Removed) => {
      if (target.kind === 'mic')
        await callMixingTool('room_remove_mic', { micId: target.item.id })
      else
        await callMixingTool('room_remove_source', {
          sourceId: target.item.id,
        })
      return target
    },
    // A new removal's outcome replaces an earlier Undo's error.
    onMutate: () => {
      undo.reset()
    },
    onSuccess: setRemoved,
    onSettled: refresh,
  })
  const undo = useMutation({
    mutationFn: async (target: Removed) => {
      const { id, name, notes } = target.item
      if (target.kind === 'mic') {
        const mic = target.item
        await callMixingTool('room_set_mic', {
          id,
          name,
          ...(mic.profileId && { profileId: mic.profileId }),
          ...(mic.input && { input: mic.input }),
          ...(mic.sourceId && { sourceId: mic.sourceId }),
          ...(notes && { notes }),
        })
      } else {
        const source = target.item
        await callMixingTool('room_set_source', {
          id,
          name,
          kind: source.kind,
          inputs: source.inputs ?? [],
          ...(source.partOfId && { partOfId: source.partOfId }),
          ...(notes && { notes }),
        })
      }
      if (!target.performerId) return
      const link = stage?.performers.find(
        (l) => l.performerId === target.performerId,
      )
      await callMixingTool('room_link_performer', {
        performerId: target.performerId,
        ...(target.kind === 'mic'
          ? { micIds: [...(link?.micIds ?? []), id] }
          : { sourceIds: [...(link?.sourceIds ?? []), id] }),
      })
    },
    onMutate: () => {
      remove.reset()
    },
    onSuccess: () => setRemoved(null),
    onSettled: refresh,
  })
  return { removed, remove, undo, dismiss: () => setRemoved(null) }
}
