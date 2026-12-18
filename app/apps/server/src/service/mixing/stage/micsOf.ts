import { type SingWhen, singerOn } from './singerOn'
import type { Stage } from './types'

/** The mics a performer sings into for this song or event: the usual ones they keep, plus the ones they take over. */
export function micsOf(
  stage: Stage,
  performerId: string,
  when: SingWhen = {},
): string[] {
  const usual =
    stage.performers.find((l) => l.performerId === performerId)?.micIds ?? []
  const candidates = new Set([
    ...usual,
    ...stage.singerChanges
      .filter((c) => c.performerId === performerId)
      .map((c) => c.micId),
  ])
  return [...candidates].filter(
    (micId) => singerOn(stage, micId, when) === performerId,
  )
}
