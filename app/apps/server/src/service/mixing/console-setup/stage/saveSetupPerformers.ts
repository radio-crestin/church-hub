import { findPerformer, listPerformers, setPerformer } from '../../performers'
import { linkStagePerformer, readStage } from '../../stage'
import type { PlannedPerformer, SavedPerformers } from '../types'

const key = (name: string) => name.trim().toLowerCase()

/**
 * Creates or updates the planned performers and puts each on the stage with
 * their mics (on top of the mics they already sing into). Returns what it
 * wrote, for undo, with a line per changed role or monitor.
 */
export function saveSetupPerformers(
  roomId: string,
  planned: PlannedPerformer[],
): { saved: SavedPerformers; summary: string; reported: string[] } {
  const stage = readStage(roomId)
  const book = listPerformers()
  const saved: SavedPerformers = {
    created: [],
    changed: [],
    links: stage.performers.map((l) => ({
      performerId: l.performerId,
      micIds: [...l.micIds],
      sourceIds: [...l.sourceIds],
    })),
  }
  const reported: string[] = []
  for (const p of planned) {
    const existing =
      findPerformer(p.performerId) ??
      book.find((b) => key(b.name) === key(p.name))
    const monitor =
      p.monitor || p.bus !== undefined
        ? {
            ...(p.monitor && { kind: p.monitor }),
            ...(p.bus !== undefined && { bus: p.bus }),
          }
        : undefined
    const id = existing
      ? existing.id
      : setPerformer({
          name: p.name,
          ...(p.role && { role: p.role }),
          ...(monitor && { monitor }),
        }).id
    if (existing) {
      saved.changed.push({
        id: existing.id,
        ...(p.role && { role: existing.role }),
        ...(monitor && {
          monitor: {
            ...(existing.monitor.kind && { kind: existing.monitor.kind }),
            ...(existing.monitor.bus !== undefined && {
              bus: existing.monitor.bus,
            }),
          },
        }),
        wasOnStage: stage.performers.some((l) => l.performerId === existing.id),
      })
      setPerformer({
        id,
        ...(p.role && { role: p.role }),
        ...(monitor && { monitor }),
      })
      if (p.changes?.length) reported.push(`${p.name}: ${p.changes.join(', ')}`)
    } else saved.created.push(id)
    const usual =
      stage.performers.find((l) => l.performerId === id)?.micIds ?? []
    if (p.mics.length)
      linkStagePerformer(roomId, {
        performerId: id,
        micIds: [...new Set([...usual, ...p.mics])],
      })
  }
  return {
    saved,
    reported,
    summary: `${saved.created.length} created, ${saved.changed.length} linked`,
  }
}
