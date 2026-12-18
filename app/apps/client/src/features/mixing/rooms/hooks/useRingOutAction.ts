import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'

/** A ring-out write (ringout_run, ringout_stop, ringout_undo); the ring-outs are read again after it. */
export function useRingOutAction<I extends object, T = unknown>(name: string) {
  return useMixingToolAction<I, T>('ringout', name)
}
