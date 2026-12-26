import type { AutomationProblem } from '../types'

/** The scenes an automation waits for that OBS no longer has (renamed or deleted there): it applies again if one of that name comes back. */
export const lostScenes = (
  scenes: string[],
  known: Set<string>,
): AutomationProblem[] =>
  scenes
    .filter((scene) => !known.has(scene))
    .map((scene) => ({ kind: 'lostScene', scene }))
