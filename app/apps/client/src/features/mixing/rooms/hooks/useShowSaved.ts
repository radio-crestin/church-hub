import { useQueryClient } from '@tanstack/react-query'

import type { Room, RoomItem } from '../types'
import { roomQueryKey } from '../utils/roomQueryKey'

/**
 * Shows a speaker's or mic position's change at once, before the server
 * answers, so the next nudge or typed field starts from it; the room is read
 * again once the write settles, which puts back the saved truth (the write
 * `holds` the room's read until then: useItemWrite).
 */
export function useShowSaved(roomId: string) {
  const queryClient = useQueryClient()
  const queryKey = roomQueryKey(roomId)
  return async (item: RoomItem, fields: object) => {
    // A read already on its way would bring back the place before this
    // change; cancelling it puts back the room as it was before that read,
    // so the change is shown only once the cancel is done.
    await queryClient.cancelQueries({ queryKey })
    queryClient.setQueryData<Room>(queryKey, (room) => {
      if (!room) return room
      const list = item.kind === 'speaker' ? 'speakers' : 'micPositions'
      return {
        ...room,
        [list]: room[list].map((entry) =>
          entry.id === item.id ? { ...entry, ...fields } : entry,
        ),
      }
    })
  }
}
