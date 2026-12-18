import { changeStage } from './changeStage'
import type { StagePerformer } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** Takes a performer off a room's stage (they keep their profile and notes); returns who is left. */
export function unlinkStagePerformer(
  roomId: string | undefined,
  performerId: string,
): StagePerformer[] {
  return changeStage(roomId, (stage) => {
    if (!stage.performers.some((l) => l.performerId === performerId))
      throw new MixingInputError(
        `Performer "${performerId}" is not on this room's stage`,
      )
    stage.performers = stage.performers.filter(
      (l) => l.performerId !== performerId,
    )
    stage.singerChanges = stage.singerChanges.filter(
      (c) => c.performerId !== performerId,
    )
    return stage.performers
  })
}
