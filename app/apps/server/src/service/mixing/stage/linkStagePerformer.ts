import { changeStage } from './changeStage'
import { requireStageMic } from './requireStageMic'
import { requireStageSource } from './requireStageSource'
import type { StagePerformer } from './types'

export interface LinkInput {
  performerId: string
  /** Replaces the mics they usually sing into here. */
  micIds?: string[]
  /** Replaces the instruments they play here. */
  sourceIds?: string[]
}

/**
 * Puts a performer on a room's stage, or changes the mics and instruments
 * they use there. A mic has one usual singer: giving it to this performer
 * takes it from the others.
 */
export function linkStagePerformer(
  roomId: string | undefined,
  input: LinkInput,
): StagePerformer {
  return changeStage(roomId, (stage) => {
    for (const micId of input.micIds ?? []) requireStageMic(stage, micId)
    for (const sourceId of input.sourceIds ?? [])
      requireStageSource(stage, sourceId)
    const existing = stage.performers.find(
      (l) => l.performerId === input.performerId,
    )
    const link: StagePerformer = {
      performerId: input.performerId,
      micIds: [...new Set(input.micIds ?? existing?.micIds ?? [])],
      sourceIds: [...new Set(input.sourceIds ?? existing?.sourceIds ?? [])],
    }
    stage.performers = [
      ...stage.performers
        .filter((l) => l.performerId !== input.performerId)
        .map((other) => ({
          ...other,
          micIds: other.micIds.filter((m) => !link.micIds.includes(m)),
        })),
      link,
    ]
    return link
  })
}
