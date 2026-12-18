import { changeStage } from './changeStage'
import { dropStageItem } from './dropStageItem'
import { requireStageMic } from './requireStageMic'
import type { StageMic } from './types'

/** Takes a mic off the stage, and off the performers who sang into it. Returns the mics left. */
export function removeStageMic(
  roomId: string | undefined,
  micId: string,
): StageMic[] {
  return changeStage(roomId, (stage) => {
    requireStageMic(stage, micId)
    stage.mics = stage.mics.filter((m) => m.id !== micId)
    dropStageItem(stage, { micId })
    return stage.mics
  })
}
