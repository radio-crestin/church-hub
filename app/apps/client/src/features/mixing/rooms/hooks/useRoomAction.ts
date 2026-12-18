import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'

/** A room write tool (room_update, room_set_speaker, …) as a mutation; the rooms are read again after it. */
export function useRoomAction<I extends object, T = unknown>(name: string) {
  return useMixingToolAction<I, T>('rooms', name)
}
