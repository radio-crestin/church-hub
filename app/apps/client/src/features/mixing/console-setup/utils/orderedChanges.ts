import type { ConsoleSetup, DiffGroup } from '../types'

/** The changed strips, the ones that need a look first, each with why. */
export function orderedChanges(
  setup: ConsoleSetup,
): Array<{ group: DiffGroup; risks: string[] }> {
  const all = setup.diff.groups.map((group) => ({
    group,
    risks: setup.risks[group.strip] ?? [],
  }))
  return [
    ...all.filter((c) => c.risks.length > 0),
    ...all.filter((c) => c.risks.length === 0),
  ]
}
