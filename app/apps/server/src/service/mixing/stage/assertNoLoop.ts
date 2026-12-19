import { requireStageSource } from './requireStageSource'
import type { Stage } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** A drum is part of its kit: never of itself, through any number of steps. */
export function assertNoLoop(stage: Stage, id: string, partOfId: string): void {
  for (
    let parent: string | undefined = partOfId;
    parent;
    parent = requireStageSource(stage, parent).partOfId
  ) {
    if (parent === id)
      throw new MixingInputError(
        `Source "${id}" cannot be part of "${partOfId}": that would make a loop`,
      )
  }
}
