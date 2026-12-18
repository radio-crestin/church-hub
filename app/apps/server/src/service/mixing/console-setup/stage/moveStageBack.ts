import { changeStage } from '../../stage'
import type { StageMove } from '../types'

/** Puts the stage's mics and sources back on the channels they had before the setup moved them. */
export function moveStageBack(roomId: string, moves: StageMove[]): void {
  if (moves.length === 0) return
  changeStage(roomId, (stage) => {
    for (const move of moves) {
      const mic = move.micId
        ? stage.mics.find((m) => m.id === move.micId)
        : undefined
      if (mic?.input?.channel === move.to) mic.input = { channel: move.from }
      const source = move.sourceId
        ? stage.sources.find((s) => s.id === move.sourceId)
        : undefined
      if (source)
        source.inputs = (source.inputs ?? []).map((ref) =>
          ref.channel === move.to ? { channel: move.from } : ref,
        )
    }
  })
}
