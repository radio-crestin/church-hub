import { listPerformers } from './listPerformers'
import type { MonitorPreferences, PerformerRole } from './types'
import { requireRoom } from '../memory'
import { guessVoiceRole } from '../notes/guessVoiceRole'
import { slugify } from '../slugify'
import { readStage } from '../stage'

export interface ImportProposal {
  sourceId: string
  name: string
  role: PerformerRole
  /** The source's stage mics: what the room link gives them. */
  micIds: string[]
  channels: number[]
  monitor?: MonitorPreferences
  /** create: new in the book; link: a performer of that name is there already and only needs the stage link. */
  action: 'create' | 'link'
  performerId: string
}

export interface ImportPlan {
  roomId: string
  proposals: ImportProposal[]
  notes: string[]
}

/** The monitor a console setup gave a singer, by name: filled in by the console setup's record. */
export type MonitorFinder = (name: string) => MonitorPreferences | undefined

/**
 * One proposal per vocalist source on the stage that no performer stands
 * at: with the name the stage uses, a role from the name, its mics and the
 * monitor the last console setup gave them. Nothing is written.
 */
export function planImportFromRoom(
  roomId: string | undefined,
  monitorFor: MonitorFinder = () => undefined,
): ImportPlan {
  const room = requireRoom(roomId)
  const stage = readStage(room.id)
  const byName = new Map(
    listPerformers().map((p) => [p.name.trim().toLowerCase(), p]),
  )
  const linkedSources = new Set(stage.performers.flatMap((l) => l.sourceIds))
  const linkedMics = new Set(stage.performers.flatMap((l) => l.micIds))
  const proposals = stage.sources
    .filter((s) => s.kind === 'vocalist' && !linkedSources.has(s.id))
    .flatMap((source): ImportProposal[] => {
      const mics = stage.mics.filter((m) => m.sourceId === source.id)
      if (mics.some((m) => linkedMics.has(m.id))) return []
      const existing = byName.get(source.name.trim().toLowerCase())
      const monitor = monitorFor(source.name)
      return [
        {
          sourceId: source.id,
          name: source.name,
          role: existing?.role ?? guessVoiceRole(source.name) ?? 'lead-vocal',
          micIds: mics.map((m) => m.id),
          channels: mics.flatMap((m) => (m.input ? [m.input.channel] : [])),
          ...(monitor && { monitor }),
          action: existing ? 'link' : 'create',
          performerId: existing?.id ?? slugify(source.name),
        },
      ]
    })
  return {
    roomId: room.id,
    proposals,
    notes:
      proposals.length === 0
        ? [
            'Every singer on this stage is already a performer: nothing to import.',
          ]
        : [
            'Voice type and problem areas stay empty on purpose: ask the user for them (vocal_blend_context asks about each).',
            'A performer of the same name already in the book is linked to the stage, not made twice.',
          ],
  }
}
