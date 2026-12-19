import type { Draft } from './draft'
import { unusedFx } from './fxSlotPlans'
import type { FxPlan } from '../types'

/**
 * A console send slot planned only for the computer's drum room (the whole
 * kit sends there) that the computer could not take: no channel sends to it
 * on the console, so it stays as it is.
 */
export function fxUnsent(draft: Draft, fx: FxPlan[]): FxPlan[] {
  return fx.map((f) => {
    const use = f.feeds
    if (f.use !== 'send' || !use) return f
    return draft.inputs.some((i) => i.rule.fx[use] !== undefined)
      ? f
      : unusedFx(draft, f.slot, use)
  })
}
