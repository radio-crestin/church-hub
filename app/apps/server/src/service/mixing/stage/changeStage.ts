import { readStage } from './readStage'
import type { Stage } from './types'
import { upsertStage } from './upsertStage'
import { requireRoom } from '../memory'
import { emitMixingEvent } from '../mixingEvents'

/** Reads a room's stage, changes it and saves it: the stage rules work on the whole stage at once. */
export function changeStage<T>(
  roomId: string | undefined,
  change: (stage: Stage) => T,
): T {
  const stage = readStage(requireRoom(roomId).id)
  const result = change(stage)
  upsertStage({ ...stage, updatedAt: Date.now() })
  emitMixingEvent({ type: 'stage' })
  return result
}
