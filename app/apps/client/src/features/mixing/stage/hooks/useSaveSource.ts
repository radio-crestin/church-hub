import { useMutation, useQueryClient } from '@tanstack/react-query'

import { agentQueryKey } from '../../agents/constants'
import { callMixingTool } from '../../agents/service/callMixingTool'
import type { SourceKind, Stage, StageSource } from '../types'

export interface SourceDraft {
  id: string | null
  name: string
  kind: SourceKind
  /** The channels it is DI'd or lined into. */
  channels: number[]
  partOfId: string | null
  /** Who plays it, or sings (a vocalist). */
  playerId: string | null
  notes: string
}

/** Saves a source and who plays it. */
export function useSaveSource(stage: Stage | undefined) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (draft: SourceDraft) => {
      const source = await callMixingTool<StageSource>('room_set_source', {
        ...(draft.id ? { id: draft.id } : {}),
        name: draft.name.trim(),
        kind: draft.kind,
        inputs: draft.channels.map((channel) => ({ channel })),
        partOfId: draft.partOfId,
        notes: draft.notes,
      })
      const players = stage?.performers.filter((l) =>
        l.sourceIds.includes(source.id),
      )
      for (const link of players ?? []) {
        if (link.performerId === draft.playerId) continue
        await callMixingTool('room_link_performer', {
          performerId: link.performerId,
          sourceIds: link.sourceIds.filter((id) => id !== source.id),
        })
      }
      if (
        draft.playerId &&
        !players?.some((l) => l.performerId === draft.playerId)
      ) {
        const link = stage?.performers.find(
          (l) => l.performerId === draft.playerId,
        )
        await callMixingTool('room_link_performer', {
          performerId: draft.playerId,
          sourceIds: [...(link?.sourceIds ?? []), source.id],
        })
      }
      return source
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: agentQueryKey('stage') }),
  })
}
