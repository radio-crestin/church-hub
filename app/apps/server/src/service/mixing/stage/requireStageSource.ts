import { knownIds } from './knownIds'
import type { Stage, StageSource } from './types'
import { MixingInputError } from '../console/mixingErrors'

export function requireStageSource(
  stage: Stage,
  sourceId: string,
): StageSource {
  const source = stage.sources.find((s) => s.id === sourceId)
  if (!source)
    throw new MixingInputError(
      `Source "${sourceId}" not found. Known sources: ${knownIds(stage.sources)}`,
    )
  return source
}
