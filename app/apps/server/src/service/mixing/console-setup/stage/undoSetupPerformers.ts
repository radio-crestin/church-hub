import { listSoundNotes } from '../../notes/listSoundNotes'
import {
  findPerformer,
  listPerformerSettings,
  removePerformer,
  setPerformer,
} from '../../performers'
import {
  linkStagePerformer,
  readStage,
  unlinkStagePerformer,
} from '../../stage'
import type { SavedPerformers } from '../types'

/** Takes someone off the stage; false when they were off it already. */
function offStage(roomId: string, performerId: string): boolean {
  if (!readStage(roomId).performers.some((l) => l.performerId === performerId))
    return false
  unlinkStagePerformer(roomId, performerId)
  return true
}

/**
 * Takes back what applying saved: the stage links first (a mic the setup gave
 * someone goes back to whoever had it), then the performers it created go,
 * unless notes or saved settings were written on them since (then they only
 * leave the stage), and changed fields go back to what they were.
 */
export function undoSetupPerformers(
  roomId: string,
  saved: SavedPerformers,
): string[] {
  const lines: string[] = []
  const stage = readStage(roomId)
  for (const link of saved.links) {
    const performer = findPerformer(link.performerId)
    if (!performer) continue
    const micIds = link.micIds.filter((id) =>
      stage.mics.some((m) => m.id === id),
    )
    const sourceIds = link.sourceIds.filter((id) =>
      stage.sources.some((s) => s.id === id),
    )
    const gone = [...link.micIds, ...link.sourceIds].filter(
      (id) => !micIds.includes(id) && !sourceIds.includes(id),
    )
    linkStagePerformer(roomId, {
      performerId: link.performerId,
      micIds,
      sourceIds,
    })
    if (gone.length)
      lines.push(
        `"${performer.name}" is back on their mics and sources, except ${gone.map((id) => `"${id}"`).join(', ')}: no longer on the stage.`,
      )
  }
  for (const id of saved.created) {
    const performer = findPerformer(id)
    if (!performer) continue
    const used =
      listPerformerSettings(id).length > 0 ||
      listSoundNotes({ performerId: id, limit: 1 }).length > 0
    if (used) {
      offStage(roomId, id)
      lines.push(
        `"${performer.name}" was kept: notes or saved settings were written on them since. They are off the stage.`,
      )
    } else {
      removePerformer(id)
      lines.push(`"${performer.name}" removed (the setup created them).`)
    }
  }
  for (const before of saved.changed) {
    const performer = findPerformer(before.id)
    if (!performer) continue
    if (before.role || before.monitor) {
      // A field the setup set where there was none goes back to none: null clears it.
      const monitor = before.monitor && {
        kind: before.monitor.kind ?? null,
        bus: before.monitor.bus ?? null,
      }
      setPerformer({
        id: before.id,
        ...(before.role && { role: before.role }),
        ...(monitor && { monitor }),
      })
      lines.push(`"${performer.name}" put back as they were.`)
    }
    if (!before.wasOnStage && offStage(roomId, before.id))
      lines.push(`"${performer.name}" is off the stage again.`)
  }
  return lines
}
