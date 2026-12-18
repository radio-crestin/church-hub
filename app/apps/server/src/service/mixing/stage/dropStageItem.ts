import type { Stage } from './types'

/** A removed mic or source leaves the performers' links (and a mic its singer changes). */
export function dropStageItem(
  stage: Stage,
  item: { micId?: string; sourceId?: string },
): void {
  stage.performers = stage.performers.map((link) => ({
    ...link,
    micIds: link.micIds.filter((m) => m !== item.micId),
    sourceIds: link.sourceIds.filter((s) => s !== item.sourceId),
  }))
  if (item.micId)
    stage.singerChanges = stage.singerChanges.filter(
      (c) => c.micId !== item.micId,
    )
}
