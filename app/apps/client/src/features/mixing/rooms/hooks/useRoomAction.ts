import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'

/**
 * A room write tool (room_update, room_set_speaker, …) as a mutation; the
 * rooms are read again after it. `timeoutMs`: for one that waits on purpose
 * (a sweep, its analysis), longer than the usual 15 s.
 */
export function useRoomAction<I extends object, T = unknown>(
  name: string,
  timeoutMs?: number,
) {
  return useMixingToolAction<I, T>('rooms', name, timeoutMs)
}
