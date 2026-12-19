import { MixingInputError } from '../../console/mixingErrors'
import type { Speaker } from '../../rooms/types'

/** Refuses simulation overrides for a speaker that is not measured: a typo would silently do nothing. */
export function refuseUnknownOverrides(
  speakers: Speaker[],
  overrides: Record<string, unknown> | undefined,
): void {
  const measured = new Set(speakers.map((s) => s.id))
  const unknown = Object.keys(overrides ?? {}).filter((id) => !measured.has(id))
  if (unknown.length > 0) {
    throw new MixingInputError(
      `simulateOverrides names ${unknown.join(', ')}, not measured here: ${[...measured].join(', ')}`,
    )
  }
}
