import { knownIds } from './knownIds'
import type { Stage, StageMic } from './types'
import { MixingInputError } from '../console/mixingErrors'

export function requireStageMic(stage: Stage, micId: string): StageMic {
  const mic = stage.mics.find((m) => m.id === micId)
  if (!mic)
    throw new MixingInputError(
      `Mic "${micId}" not found. Known mics: ${knownIds(stage.mics)}`,
    )
  return mic
}
