import { applyMixValues } from './applyMixValues'
import type { SoloLoopProblem } from '../types'

/** Writes the fix of each problem, as one change the person can undo. */
export function fixSoloLoop(problems: SoloLoopProblem[]) {
  return applyMixValues(
    problems.flatMap(({ fix }) =>
      fix
        ? [
            {
              target: { kind: 'console' as const },
              param: fix.address,
              value: fix.value,
            },
          ]
        : [],
    ),
  )
}
