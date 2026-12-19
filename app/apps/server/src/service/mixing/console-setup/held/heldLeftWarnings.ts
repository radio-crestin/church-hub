import { englishText } from '../../planText/englishText'
import type { PlanText } from '../../planText/planText'
import { setupText } from '../planner/setupText'
import type { Setting } from '../types'

/** One warning per holder whose settings the setup leaves as they are: "Host FX slot "Vocal Plate" needs 2 settings…". */
export function heldLeftWarnings(
  left: Array<Setting & { holder: PlanText }>,
): PlanText[] {
  const byHolder = new Map<string, { holder: PlanText; count: number }>()
  for (const { holder } of left) {
    const key = englishText(holder)
    const known = byHolder.get(key)
    if (known) known.count++
    else byHolder.set(key, { holder, count: 1 })
  }
  return [...byHolder.values()].map(({ holder, count }) =>
    setupText('heldLeft', { holder, count }),
  )
}
