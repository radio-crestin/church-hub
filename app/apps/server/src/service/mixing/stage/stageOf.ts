import { micsOf } from './micsOf'
import type { Stage } from './types'

/** A performer on a stage: their usual mics with channels, and their instruments. */
export function stageOf(stage: Stage, performerId: string) {
  const link = stage.performers.find((l) => l.performerId === performerId)
  return {
    mics: micsOf(stage, performerId)
      .flatMap((id) => stage.mics.filter((m) => m.id === id))
      .map((m) => ({
        id: m.id,
        name: m.name,
        ...(m.model && { model: m.model }),
        ...(m.input && { channel: m.input.channel }),
      })),
    instruments: (link?.sourceIds ?? [])
      .flatMap((id) => stage.sources.filter((s) => s.id === id))
      .map((s) => ({ id: s.id, name: s.name, kind: s.kind })),
  }
}
