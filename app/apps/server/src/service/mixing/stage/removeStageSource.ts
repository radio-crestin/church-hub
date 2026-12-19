import { changeStage } from './changeStage'
import { dropStageItem } from './dropStageItem'
import { requireStageSource } from './requireStageSource'

export interface RemovedSource {
  removed: string
  /** Its mics: they stay on the stage, aimed at nothing. */
  unlinkedMicIds: string[]
  /** A kit's drums: sources of their own now. */
  detachedSourceIds: string[]
}

/** Takes a source off the stage; its mics stay (unlinked) and its pieces become sources of their own. */
export function removeStageSource(
  roomId: string | undefined,
  sourceId: string,
): RemovedSource {
  return changeStage(roomId, (stage) => {
    requireStageSource(stage, sourceId)
    stage.sources = stage.sources.filter((s) => s.id !== sourceId)
    dropStageItem(stage, { sourceId })
    const unlinkedMicIds = stage.mics
      .filter((m) => m.sourceId === sourceId)
      .map((m) => m.id)
    const detachedSourceIds = stage.sources
      .filter((s) => s.partOfId === sourceId)
      .map((s) => s.id)
    stage.mics = stage.mics.map(({ sourceId: linked, ...mic }) =>
      linked === sourceId
        ? mic
        : { ...mic, ...(linked && { sourceId: linked }) },
    )
    stage.sources = stage.sources.map(({ partOfId, ...source }) =>
      partOfId === sourceId
        ? source
        : { ...source, ...(partOfId && { partOfId }) },
    )
    return { removed: sourceId, unlinkedMicIds, detachedSourceIds }
  })
}
