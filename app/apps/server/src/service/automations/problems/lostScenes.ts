import type { AutomationProblem } from '../types'

/** The scenes an automation waits for that can't come on any more (renamed or deleted in OBS): it applies again if one of that name comes back. */
export const lostScenes = (
  scenes: string[],
  known: Set<string>,
): AutomationProblem[] =>
  scenes
    .filter((scene) => !known.has(scene))
    .map((scene) => ({ kind: 'lostScene', scene }))
