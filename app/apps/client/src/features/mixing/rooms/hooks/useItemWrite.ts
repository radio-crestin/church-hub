import { useRoomAction } from './useRoomAction'
import { useShowSaved } from './useShowSaved'
import type { RoomItem } from '../types'
import { roomQueryKey } from '../utils/roomQueryKey'

/**
 * Saving and removing a room's speakers and mic positions: one change at a
 * time, only the given fields (room_set_speaker, room_set_mic_position).
 */
export function useItemWrite(roomId: string) {
  // Shown at once (useShowSaved): the room's read waits for them.
  const holds = roomQueryKey(roomId)
  const setSpeaker = useRoomAction<object>('room_set_speaker', { holds })
  const setMic = useRoomAction<object>('room_set_mic_position', { holds })
  const removeSpeaker = useRoomAction<object>('room_remove_speaker')
  const removeMic = useRoomAction<object>('room_remove_mic_position')

  const showSaved = useShowSaved(roomId)

  const save = (item: RoomItem, fields: object) => {
    void showSaved(item, fields)
    ;(item.kind === 'speaker' ? setSpeaker : setMic).mutate({
      roomId,
      id: item.id,
      ...fields,
    })
  }

  const remove = (item: RoomItem, onRemoved: () => void) =>
    item.kind === 'speaker'
      ? removeSpeaker.mutate(
          { roomId, speakerId: item.id },
          { onSuccess: onRemoved },
        )
      : removeMic.mutate(
          { roomId, micPositionId: item.id },
          { onSuccess: onRemoved },
        )

  const error = [setSpeaker, setMic, removeSpeaker, removeMic].find(
    (action) => action.error,
  )?.error

  return {
    save,
    remove,
    pending: removeSpeaker.isPending || removeMic.isPending,
    error: error?.message,
  }
}

export type ItemWrite = ReturnType<typeof useItemWrite>
