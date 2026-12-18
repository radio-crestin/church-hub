import { changeStage } from '../../stage'
import type { ConsolePlan, StageMove } from '../types'

/** The stage's mics and DI'd sources follow their input to its new channel; returns what moved, for undo. */
export function relinkStage(roomId: string, plan: ConsolePlan): StageMove[] {
  const moved = plan.channels.filter((c) => c.fromChannel !== c.channel)
  if (moved.length === 0) return []
  return changeStage(roomId, (stage) => {
    const moves: StageMove[] = []
    for (const c of moved) {
      const mic = c.micId ? stage.mics.find((m) => m.id === c.micId) : undefined
      // Only while it is still on the channel the plan read (it may have moved since).
      if (mic?.input?.channel === c.fromChannel) {
        mic.input = { channel: c.channel }
        moves.push({ micId: mic.id, from: c.fromChannel, to: c.channel })
      }
    }
    for (const source of stage.sources) {
      source.inputs = (source.inputs ?? []).map((ref) => {
        const c = moved.find(
          (m) => m.sourceId === source.id && m.fromChannel === ref.channel,
        )
        if (!c) return ref
        moves.push({ sourceId: source.id, from: c.fromChannel, to: c.channel })
        return { channel: c.channel }
      })
    }
    return moves
  })
}
