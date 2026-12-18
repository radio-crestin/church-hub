import { useMixingToolAction } from '../../agents/hooks/useMixingToolAction'

/** A recordings tool that changes something; the Recordings view reads again when it is done. */
export function useRecordingAction<I extends object, T = unknown>(
  name: string,
) {
  return useMixingToolAction<I, T>('recordings', name)
}
