import { useMutation, useQueryClient } from '@tanstack/react-query'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { Stage, StageMic } from '../types'

export interface MicDraft {
  id: string | null
  name: string
  profileId: string | null
  channel: number | null
  sourceId: string | null
  /** Who usually sings into it. */
  singerId: string | null
  notes: string
}

/** Saves a mic and who usually sings into it (one usual singer per mic). */
export function useSaveMic(stage: Stage | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: MicDraft) => {
      const mic = await callMixingTool<StageMic>('room_set_mic', {
        ...(draft.id ? { id: draft.id } : {}),
        name: draft.name.trim(),
        profileId: draft.profileId,
        input: draft.channel === null ? null : { channel: draft.channel },
        sourceId: draft.sourceId,
        notes: draft.notes,
      })
      const current = stage?.performers.find((l) => l.micIds.includes(mic.id))
      if (current?.performerId === (draft.singerId ?? undefined)) return mic
      if (draft.singerId) {
        const link = stage?.performers.find(
          (l) => l.performerId === draft.singerId,
        )
        await callMixingTool('room_link_performer', {
          performerId: draft.singerId,
          micIds: [...(link?.micIds ?? []), mic.id],
        })
      } else if (current) {
        await callMixingTool('room_link_performer', {
          performerId: current.performerId,
          micIds: current.micIds.filter((id) => id !== mic.id),
        })
      }
      return mic
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey('stage') }),
  })
}
