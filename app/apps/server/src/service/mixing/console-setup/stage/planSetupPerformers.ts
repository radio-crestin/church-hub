import { performerRoleOf } from './vocalRoles'
import { listPerformers, type Performer } from '../../performers'
import { slugify } from '../../slugify'
import type { Stage } from '../../stage'
import type { ConsoleInput, PlannedPerformer, SetupPerformer } from '../types'

const key = (name: string) => name.trim().toLowerCase()

/** The stage mics an input comes from: its own mic, else the mics aimed at its source, else the mics on its channel. */
function micsFor(stage: Stage, input: ConsoleInput): string[] {
  if (input.micId) return [input.micId]
  if (input.sourceId)
    return stage.mics
      .filter((m) => m.sourceId === input.sourceId)
      .map((m) => m.id)
  return stage.mics
    .filter((m) => m.input?.channel === input.channel)
    .map((m) => m.id)
}

/** What the setup would change on someone already in the book (fields it was not told stay). */
function changesTo(existing: Performer, planned: PlannedPerformer): string[] {
  return [
    ...(planned.role && planned.role !== existing.role
      ? [`role ${existing.role} → ${planned.role}`]
      : []),
    ...(planned.monitor && planned.monitor !== existing.monitor.kind
      ? [`monitor ${existing.monitor.kind ?? 'none set'} → ${planned.monitor}`]
      : []),
    ...(planned.bus !== undefined && planned.bus !== existing.monitor.bus
      ? [`monitor bus ${existing.monitor.bus ?? 'none'} → ${planned.bus}`]
      : []),
  ]
}

/**
 * Who applying the setup saves: an input's `performer` is a person (with the
 * vocal role of their channel); a `performers` entry gives that person their
 * monitor, and one nobody is named on is a shared mix, not someone.
 */
export function planSetupPerformers(
  stage: Stage,
  inputs: ConsoleInput[],
  performers: SetupPerformer[] = [],
): PlannedPerformer[] {
  const byName = new Map(listPerformers().map((p) => [key(p.name), p]))
  const planned = new Map<string, PlannedPerformer>()
  for (const input of inputs) {
    if (!input.performer) continue
    const role = performerRoleOf(input.role)
    const entry = planned.get(key(input.performer)) ?? {
      performerId:
        byName.get(key(input.performer))?.id ?? slugify(input.performer),
      name: input.performer,
      mics: [],
      channels: [],
      action: 'create' as const,
    }
    entry.mics = [...new Set([...entry.mics, ...micsFor(stage, input)])]
    entry.channels = [...new Set([...entry.channels, input.channel])].sort(
      (a, b) => a - b,
    )
    if (role && !entry.role) entry.role = role
    planned.set(key(input.performer), entry)
  }
  for (const p of performers) {
    const entry = planned.get(key(p.name))
    if (!entry) continue
    entry.monitor = p.monitor
    if (p.bus) entry.bus = p.bus
  }
  return [...planned.values()].map((entry) => {
    const existing = byName.get(key(entry.name))
    if (!existing) return entry
    const changes = changesTo(existing, entry)
    return {
      ...entry,
      performerId: existing.id,
      action: changes.length ? ('update' as const) : ('link' as const),
      ...(changes.length && { changes }),
    }
  })
}
