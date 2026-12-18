import type { Draft } from './draft'
import type { SetupPerformer } from '../types'

/** Who gets a monitor mix: the performers given, else everyone named on an input (a wedge each). */
export function monitorsOf(draft: Draft): SetupPerformer[] {
  const given = draft.request.performers ?? []
  if (given.length) return given.filter((p) => p.monitor !== 'none')
  const named = [
    ...new Set(draft.inputs.flatMap((i) => (i.performer ? [i.performer] : []))),
  ]
  return named.map((name) => ({ name, monitor: 'wedge' }))
}
