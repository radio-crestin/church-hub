import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'

/**
 * A room write tool (room_update, room_set_speaker, …) as a mutation; the
 * rooms are read again after it. Options as useMixingToolAction's: a
 * longer `timeoutMs` for one that waits on purpose (a sweep, its analysis),
 * `holds` for one already shown in a read.
 */
export function useRoomAction<I extends object, T = unknown>(
  name: string,
  options?: Parameters<typeof useMixingToolAction>[2],
) {
  return useMixingToolAction<I, T>('rooms', name, options)
}
