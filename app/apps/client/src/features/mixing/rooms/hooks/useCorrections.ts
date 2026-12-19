import { useRoomAction } from './useRoomAction'
import type { PeqBand } from '../acoustics/types'

interface ApplyResult {
  verified?: boolean
  skipped?: unknown[]
  manual: string[]
  note?: string
}

/**
 * A measurement's corrections written to the console and undone, through
 * the change log (measure_apply_corrections, measure_undo_corrections):
 * one speaker at a time, with the EQ bands as they are on the chart.
 */
export function useCorrections(roomId: string, measurementId: string) {
  const apply = useRoomAction<object, ApplyResult>('measure_apply_corrections')
  const undo = useRoomAction<object, unknown>('measure_undo_corrections')

  return {
    apply: (speakerId: string, peq: PeqBand[], onDone: () => void) => {
      undo.reset()
      apply.mutate(
        {
          roomId,
          measurementId,
          speakerIds: [speakerId],
          override: {
            [speakerId]: {
              peq: peq.map(({ type, freqHz, gainDb, q }) => ({
                type,
                freqHz,
                gainDb,
                q,
              })),
            },
          },
          userAgreed: true,
        },
        { onSuccess: onDone },
      )
    },
    undo: () => {
      apply.reset()
      undo.mutate({ roomId, measurementId })
    },
    pending: apply.isPending || undo.isPending,
    applied: apply.data ?? null,
    undone: undo.isSuccess,
    error: apply.error ?? undo.error,
  }
}
